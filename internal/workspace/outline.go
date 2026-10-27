package workspace

import (
	"errors"
	"strings"
	"unicode/utf8"
)

func writingLevelCount(b Book) int {
	if len(b.WritingLevels) == 0 {
		return 3
	}
	return len(b.WritingLevels)
}
func validateWritingLevels(b Book) error {
	if len(b.WritingLevels) > 8 {
		return errors.New("at most 8 writing levels are supported")
	}
	ids := map[string]bool{}
	for _, level := range b.WritingLevels {
		if !ValidID(level.ID) || ids[level.ID] || strings.TrimSpace(level.Name) == "" || utf8.RuneCountInString(level.Name) > 100 {
			return errors.New("invalid writing level name or duplicate ID")
		}
		ids[level.ID] = true
	}
	return nil
}
