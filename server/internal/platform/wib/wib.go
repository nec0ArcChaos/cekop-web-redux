// Package wib has the café's dates and times. WIB is UTC+7 all year.
package wib

import "time"

var zone = time.FixedZone("WIB", 7*60*60)

const clock = "15:04"

// At returns the moment of a date and a time in the café, such as 2026-12-19
// and 13:00.
func At(date, at string) (time.Time, error) {
	return time.ParseInLocation(time.DateOnly+" "+clock, date+" "+at, zone)
}

// Date returns the date in the café at that moment.
func Date(moment time.Time) string { return moment.In(zone).Format(time.DateOnly) }

// Clock returns the time in the café at that moment.
func Clock(moment time.Time) string { return moment.In(zone).Format(clock) }

// Midnight returns when the day of that moment started in the café.
func Midnight(moment time.Time) time.Time {
	year, month, day := moment.In(zone).Date()
	return time.Date(year, month, day, 0, 0, 0, 0, zone)
}
