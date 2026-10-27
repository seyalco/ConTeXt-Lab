package build

import (
	"regexp"
	"strconv"
	"strings"
)

type Diagnostic struct {
	Line    int    `json:"line"`
	File    string `json:"file"`
	Message string `json:"message"`
}

var texError = regexp.MustCompile(`(?i)tex error on line\s+(\d+)\s+in file\s+([^:]+):\s*(.*)`)

// Diagnostics reports explicit engine locations, not speculative AI explanations.
func Diagnostics(log string) []Diagnostic {
	result := []Diagnostic{}
	seen := map[string]bool{}
	for _, line := range strings.Split(log, "\n") {
		match := texError.FindStringSubmatch(line)
		if match == nil || seen[match[0]] {
			continue
		}
		seen[match[0]] = true
		number, _ := strconv.Atoi(match[1])
		result = append(result, Diagnostic{Line: number, File: strings.TrimSpace(match[2]), Message: strings.TrimSpace(match[3])})
		if len(result) >= 20 {
			break
		}
	}
	return result
}
