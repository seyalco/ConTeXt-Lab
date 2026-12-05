package auth

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// Event is one auditable action. The log answers "who did what, from where,
// and did it succeed" for every sensitive operation, including AI tool calls.
type Event struct {
	Time   time.Time `json:"time"`
	Actor  string    `json:"actor"`
	Action string    `json:"action"`
	Target string    `json:"target,omitempty"`
	Remote string    `json:"remote,omitempty"`
	OK     bool      `json:"ok"`
	Detail string    `json:"detail,omitempty"`
}

// Audit is an append-only JSONL log. Appends are serialised and flushed per
// line so a crash cannot corrupt earlier entries.
type Audit struct {
	path string
	mu   sync.Mutex
}

// OpenAudit prepares an audit log at path. The file is created lazily on the
// first record, so an installation that never logs in stays clean.
func OpenAudit(path string) *Audit {
	return &Audit{path: path}
}

// Record appends one event. A failure to write is returned to the caller
// rather than swallowed: losing the audit trail silently is worse than a
// failed request.
func (a *Audit) Record(event Event) error {
	if event.Time.IsZero() {
		event.Time = time.Now().UTC()
	}
	raw, err := json.Marshal(event)
	if err != nil {
		return err
	}
	raw = append(raw, '\n')

	a.mu.Lock()
	defer a.mu.Unlock()
	if dir := filepath.Dir(a.path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return err
		}
	}
	file, err := os.OpenFile(a.path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	defer file.Close()
	if _, err := file.Write(raw); err != nil {
		return err
	}
	return file.Sync()
}

// Recent returns the newest events, capped at limit. It is read-only and
// intended for an admin screen, not for the log itself.
func (a *Audit) Recent(limit int) ([]Event, error) {
	if limit <= 0 {
		limit = 100
	}
	file, err := os.Open(a.path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	defer file.Close()

	var events []Event
	scanner := bufio.NewScanner(file)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for scanner.Scan() {
		var event Event
		if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
			// A torn last line after a crash is not worth failing over.
			continue
		}
		events = append(events, event)
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("auth: read audit log: %w", err)
	}
	if len(events) > limit {
		events = events[len(events)-limit:]
	}
	return events, nil
}
