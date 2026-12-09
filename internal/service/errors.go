package service

import "github.com/barthjs/swim-timer/internal/store"

// DataFileError reports a stored file whose content cannot be read, with its name and the position in it.
type DataFileError = store.DataFileError

// ExistsError is returned when a file of the name exists and the call may not replace it.
type ExistsError = store.ExistsError
