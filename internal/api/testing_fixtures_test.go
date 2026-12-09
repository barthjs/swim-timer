package api_test

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/brianvoe/gofakeit/v7"
	"github.com/stretchr/testify/require"
	"golang.org/x/text/encoding/charmap"

	"github.com/barthjs/swim-timer/internal/api"
	"github.com/barthjs/swim-timer/internal/apitest"
	"github.com/barthjs/swim-timer/internal/config"
	"github.com/barthjs/swim-timer/internal/domain"
	"github.com/barthjs/swim-timer/internal/media"
	"github.com/barthjs/swim-timer/internal/omega"
	"github.com/barthjs/swim-timer/internal/recording"
)

// newAuthLoginRequest returns a login with a random password, which never matches the admin password.
func newAuthLoginRequest(f *gofakeit.Faker) api.AuthLoginRequest {
	return api.AuthLoginRequest{
		Password: f.Password(true, true, true, false, false, 20),
	}
}

// newS3StorageSettings returns the settings of an S3 storage with every required field.
func newS3StorageSettings(f *gofakeit.Faker) api.StorageSettings {
	return api.StorageSettings{
		Driver: string(media.DriverS3),
		S3: api.S3Settings{
			Endpoint:  f.URL(),
			Bucket:    f.LetterN(10),
			AccessKey: f.LetterN(16),
			SecretKey: f.LetterN(32),
		},
	}
}

// newConfigRequest returns a valid save request for cfg with random values.
func newConfigRequest(f *gofakeit.Faker, cfg config.Config) api.ConfigSaveRequest {
	return api.ConfigSaveRequest{
		App: api.AppSettings{
			Name:     f.AppName(),
			Env:      string(cfg.App.Env),
			Secret:   f.Password(true, true, true, false, false, 16),
			Language: string(cfg.App.Language),
		},
		Log: api.LogSettings{
			Level:   cfg.Log.RawLevel,
			Channel: string(cfg.Log.Channel),
			Format:  string(cfg.Log.Format),
		},
		Server: api.ServerSettings{
			Host:               cfg.Server.Host,
			Port:               f.IntRange(1024, 65535),
			CORSAllowedOrigins: cfg.Server.CORSAllowedOrigins,
		},
		Storage: api.StorageSettings{
			Driver: string(cfg.Storage.Driver),
			Path:   cfg.Storage.Path,
		},
		Theme: api.ThemeSettings{
			Primary: f.HexColor(),
		},
		Timing: api.TimingSettings{
			SerialPort: f.LetterN(10),
			BaudRate:   cfg.Timing.BaudRate,
			PoolLength: f.IntRange(0, 100),
		},
	}
}

// storeRecordBreak loads a meet with a record table and breaks its record, and returns the record break.
func (h *harness) storeRecordBreak() api.RecordBreakResponse {
	h.t.Helper()

	meet := newMeetFixture(h.Faker, 1)
	h.loadMeet(meet)
	h.storeRecordTable(newRecordTableFixture(h.Faker, meet, h.Config.Timing.PoolLength, 1))
	h.breakRecord(meet)

	breaks := h.Client.GET("/api/record-breaks").AssertOK().Decode[[]api.RecordBreakResponse]()
	require.Len(h.t, breaks, 1)
	return breaks[0]
}

// meetFixture is the content of the export files of a small meet with one event,
// whose heats have a competitor in each of their eight lanes.
type meetFixture struct {
	category    domain.Category
	distance    domain.Distance
	style       domain.Style
	phase       domain.Phase
	event       domain.Event
	competitors []domain.Competitor
	entries     []domain.StartEntry
}

const meetLaneCount = 8

// newMeetFixture returns a meet with heatCount heats.
func newMeetFixture(f *gofakeit.Faker, heatCount int) meetFixture {
	// At least two laps in any pool, so a split comes before the finish
	length := 100 * f.IntRange(1, 8)
	m := meetFixture{
		category: domain.Category{
			Name:         f.Noun(),
			Abbreviation: strings.ToUpper(f.LetterN(2)),
		},
		distance: domain.Distance{
			ID:     f.IntRange(1, 99),
			Name:   fmt.Sprintf("%d m", length),
			Length: length,
			Relay:  1,
		},
		style: domain.Style{
			ID:           f.IntRange(0, 99),
			Name:         f.Noun(),
			Abbreviation: strings.ToUpper(f.LetterN(2)),
		},
		phase: domain.Phase{
			ID:           f.IntRange(0, 5),
			Name:         f.Noun(),
			Abbreviation: strings.ToUpper(f.LetterN(3)),
		},
	}
	m.event = domain.Event{
		Number:     f.IntRange(1, 999),
		PhaseID:    m.phase.ID,
		HeatCount:  heatCount,
		DistanceID: m.distance.ID,
		StyleID:    m.style.ID,
		AbCat:      m.category.Abbreviation,
		Date:       f.Date().Format("06/01/02"),
		Time:       fmt.Sprintf("%02d:%02d", f.IntRange(7, 20), f.IntRange(0, 59)),
	}

	id := f.IntRange(1, 1000)
	for heat := range heatCount {
		for lane := 1; lane <= meetLaneCount; lane++ {
			competitor := domain.Competitor{
				ID:        id,
				BIB:       id,
				LastName:  f.LastName(),
				FirstName: f.FirstName(),
				BirthYear: strconv.Itoa(f.IntRange(1990, 2018)),
				AbNat:     f.Company(),
				AbCat:     m.category.Abbreviation,
			}
			m.competitors = append(m.competitors, competitor)
			m.entries = append(m.entries, domain.StartEntry{
				Event:        m.event.Number,
				PhaseID:      m.event.PhaseID,
				Heat:         heat,
				Lane:         lane,
				CompetitorID: id,
			})
			id++
		}
	}
	return m
}

// competitor returns the competitor in a lane of a heat counted from 1.
func (m meetFixture) competitor(heat, lane int) domain.Competitor {
	for _, entry := range m.entries {
		if entry.Heat == heat-1 && entry.Lane == lane {
			for _, competitor := range m.competitors {
				if competitor.ID == entry.CompetitorID {
					return competitor
				}
			}
		}
	}
	panic(fmt.Sprintf("no competitor in heat %d lane %d", heat, lane))
}

// displayName is the event name the application composes from distance, style, and category.
func (m meetFixture) displayName() string {
	return m.distance.Name + " " + m.style.Name + " " + m.category.Name
}

// loadMeet uploads the export files of a meet and reloads the meet data, as an admin does before a competition.
func (h *harness) loadMeet(m meetFixture) {
	h.t.Helper()

	admin := h.asAdmin()
	admin.POST("/api/meet/files", apitest.Multipart{
		Files: m.files(h.t),
	}).AssertOK()
	admin.POST("/api/meet/reload", nil).AssertNoContent()
}

// files returns every export file as an upload, Windows-1252 encoded as the timing software writes them.
func (m meetFixture) files(t *testing.T) []apitest.File {
	t.Helper()

	files := make([]apitest.File, 0, len(domain.MeetFiles()))
	for _, file := range domain.MeetFiles() {
		files = append(files, apitest.File{
			Field:   "files",
			Name:    string(file) + ".TXT",
			Content: windows1252(t, m.csv()[file]),
		})
	}
	return files
}

// windows1252 encodes text as the timing software writes its export files.
func windows1252(t *testing.T, text string) []byte {
	t.Helper()

	encoded, err := charmap.Windows1252.NewEncoder().String(text)
	require.NoError(t, err)
	return []byte(encoded)
}

// csv returns the rows of every export file in the layout and quoting of the timing software.
func (m meetFixture) csv() map[domain.MeetFile]string {
	var competitors, entries strings.Builder
	_, _ = competitors.WriteString("id;bib;lastname;firstname;birthyear;abNat;abCat\r\n")
	for _, c := range m.competitors {
		_, _ = fmt.Fprintf(
			&competitors,
			"%d;\"%d\";\"%s\";\"%s\";\"%s\";\"%s\";\"%s\";\r\n",
			c.ID,
			c.BIB,
			c.LastName,
			c.FirstName,
			c.BirthYear,
			c.AbNat,
			c.AbCat,
		)
	}
	_, _ = entries.WriteString("event;round;heat;lane;relais;idBib\r\n")
	for _, e := range m.entries {
		_, _ = fmt.Fprintf(&entries, "%d; %d; %d; %d; 0; %d; \r\n", e.Event, e.PhaseID, e.Heat, e.Lane, e.CompetitorID)
	}

	return map[domain.MeetFile]string{
		domain.MeetFileCategories: fmt.Sprintf("\"Category\";\"AbrevCat\"\r\n\"%s\";\"%s\"\r\n", m.category.Name, m.category.Abbreviation),
		domain.MeetFileDistances: fmt.Sprintf(
			"\"idLength\";\"Longueur\";\"Mlongueur\";\"Relais\"\r\n %d;\"%s\"; %d; %d\r\n",
			m.distance.ID,
			m.distance.Name,
			m.distance.Length,
			m.distance.Relay,
		),
		domain.MeetFileStyles:      fmt.Sprintf("idStyle;Style;StyleAbrév\r\n%d; \"%s\"; \"%s\"\r\n", m.style.ID, m.style.Name, m.style.Abbreviation),
		domain.MeetFileCompetitors: competitors.String(),
		domain.MeetFileEvents: fmt.Sprintf(
			"event;round;nbHeat;idLen;idStyle;abCat;date;time\r\n%d;%d; %d; %d; %d; \"%s\"; \"%s\";\"%s\"; \r\n",
			m.event.Number,
			m.event.PhaseID,
			m.event.HeatCount,
			m.event.DistanceID,
			m.event.StyleID,
			m.event.AbCat,
			m.event.Date,
			m.event.Time,
		),
		domain.MeetFilePhases: fmt.Sprintf(
			"idRound;TITLE;RoundAbrev;roundtext;sequence\r\n%d;\"%s\";\"%s\";\"Heat\";\"1\"\r\n",
			m.phase.ID,
			m.phase.Name,
			m.phase.Abbreviation,
		),
		domain.MeetFileStartEntries: entries.String(),
	}
}

// newLayoutSaveRequest returns a valid layout with random lanes stacked from the top.
func newLayoutSaveRequest(f *gofakeit.Faker, opts ...func(*api.LayoutSaveRequest)) api.LayoutSaveRequest {
	description := f.LoremIpsumSentence(6)
	laneCount := f.IntRange(2, 10)
	left := f.Float64Range(0, 0.2)
	right := left + f.Float64Range(0.3, 0.7)
	height := f.Float64Range(0.02, 0.07)
	anchor := domain.TextAnchor(f.RandomString([]string{
		string(domain.TextAnchorLeft),
		string(domain.TextAnchorRight),
	}))

	elements := make([]api.LayoutElementRequest, 0, laneCount)
	for lane := 1; lane <= laneCount; lane++ {
		top := 0.01 + float64(lane-1)*(height+0.005)
		elements = append(elements, api.LayoutElementRequest{
			ID:     f.LetterN(16),
			Kind:   string(domain.LayoutElementLane),
			Locked: f.Bool(),
			TL: api.LayoutPointRequest{
				X: left,
				Y: top,
			},
			TR: api.LayoutPointRequest{
				X: right,
				Y: top,
			},
			BR: api.LayoutPointRequest{
				X: right,
				Y: top + height,
			},
			BL: api.LayoutPointRequest{
				X: left,
				Y: top + height,
			},
			Lane: &api.LayoutLaneRequest{
				Number:     lane,
				TextSize:   f.IntRange(10, 100),
				TextAnchor: anchor,
			},
		})
	}

	layout := api.LayoutSaveRequest{
		Name:        layoutName(f),
		Description: &description,
		Frame: api.LayoutFrameRequest{
			Width:  f.IntRange(640, 3840),
			Height: f.IntRange(360, 2160),
		},
		Elements: elements,
	}
	for _, opt := range opts {
		opt(&layout)
	}
	return layout
}

// layoutName returns a name that addresses a layout file, so it holds no path separator.
func layoutName(f *gofakeit.Faker) string {
	return f.Noun() + "-" + f.LetterN(6)
}

// layoutPath returns the API path of a layout.
func layoutPath(name string) string {
	return "/api/layouts/" + url.PathEscape(name)
}

// storeRecording uploads a recording with a random name and returns it.
func (h *harness) storeRecording() api.RecordingResponse {
	h.t.Helper()

	return h.asAdmin().POST("/api/recordings", newRecordingUpload(h.t, h.Faker)).AssertCreated().Decode[api.RecordingResponse]()
}

// storeRecordingNamed uploads a recording with the given name and returns it.
func (h *harness) storeRecordingNamed(name string) api.RecordingResponse {
	h.t.Helper()

	upload := newRecordingUpload(h.t, h.Faker)
	upload.Files[0].Name = name
	return h.asAdmin().POST("/api/recordings", upload).AssertCreated().Decode[api.RecordingResponse]()
}

// currentRecording waits until the timing service has opened its recording and returns it.
func (h *harness) currentRecording() api.RecordingResponse {
	h.t.Helper()

	var current api.RecordingResponse
	require.Eventually(h.t, func() bool {
		for _, item := range h.asAdmin().GET("/api/recordings").AssertOK().Decode[[]api.RecordingResponse]() {
			if item.Current {
				current = item
				return true
			}
		}
		return false
	}, 5*time.Second, 10*time.Millisecond)
	return current
}

// newRecordingUpload returns an upload of a recording with one session and one frame under a random name.
func newRecordingUpload(t *testing.T, f *gofakeit.Faker) apitest.Multipart {
	t.Helper()

	at := time.Now()
	var content bytes.Buffer
	encoder := json.NewEncoder(&content)
	require.NoError(t, encoder.Encode(recording.Entry{
		Type: recording.TypeSession,
		At:   at,
		Session: &recording.Session{
			Format:  recording.FormatVersion,
			Version: f.AppVersion(),
			Source:  recording.SourceDevice,
		},
	}))
	require.NoError(t, encoder.Encode(recording.Entry{
		Type: recording.TypeData,
		At:   at.Add(time.Second),
		Data: omega.Encode(omega.FrameData{
			Kind:     omega.KindLoad,
			LapCount: 2,
			Event:    f.IntRange(1, 999),
			Heat:     f.IntRange(1, 9),
		}),
	}))

	return apitest.Multipart{
		Files: []apitest.File{
			{
				Field:   "file",
				Name:    f.LetterN(10) + ".jsonl",
				Content: content.Bytes(),
			},
		},
	}
}

// recordTableFixture is a file of records with a header of the keys of the columns,
// the mapping that reads it, and the records it holds.
type recordTableFixture struct {
	content string
	mapping api.ImportMapping
	records []api.RecordResponse
}

// newRecordTableFixture returns a file of open records of the discipline of the meet in a pool of poolLength,
// each slower than any time a test sends.
func newRecordTableFixture(f *gofakeit.Faker, meet meetFixture, poolLength, count int) recordTableFixture {
	course := "LCM"
	if poolLength == 25 {
		course = "SCM"
	}

	fixture := recordTableFixture{
		mapping: api.ImportMapping{
			Columns: map[string]string{
				"course":   "course",
				"gender":   "gender",
				"distance": "distance",
				"stroke":   "stroke",
				"time":     "time",
				"name":     "holder",
			},
		},
	}
	var content strings.Builder
	_, _ = content.WriteString("course;gender;distance;stroke;time;holder\r\n")
	for range count {
		record := api.RecordResponse{
			Course:     course,
			Gender:     meet.category.Abbreviation,
			RelayCount: 1,
			Distance:   meet.distance.Length,
			Stroke:     meet.style.Abbreviation,
			Time:       f.IntRange(300_000, 359_999),
			Name:       f.LastName() + " " + f.FirstName(),
		}
		fixture.records = append(fixture.records, record)
		_, _ = fmt.Fprintf(
			&content,
			"%s;%s;%d;%s;%d:%02d.%02d;%s\r\n",
			record.Course,
			record.Gender,
			record.Distance,
			record.Stroke,
			record.Time/6000,
			record.Time/100%60,
			record.Time%100,
			record.Name,
		)
	}
	fixture.content = content.String()
	return fixture
}

// storeRecordTable creates an enabled record table with the records of the fixture and returns it.
func (h *harness) storeRecordTable(fixture recordTableFixture) api.RecordTableResponse {
	h.t.Helper()

	upload := recordUpload(h.t, fixture.content, newRecordTableCreateRequest(h.Faker, fixture))
	return h.asAdmin().POST("/api/record-tables", upload).AssertCreated().Decode[api.RecordTableResponse]()
}

// recordUpload returns the multipart body of an upload of a file of records with the request as its data.
func recordUpload(t *testing.T, content string, request any) apitest.Multipart {
	t.Helper()

	data, err := json.Marshal(request)
	require.NoError(t, err)
	return apitest.Multipart{
		Fields: map[string]string{
			"data": string(data),
		},
		Files: []apitest.File{
			{
				Field:   "file",
				Name:    "records.csv",
				Content: []byte(content),
			},
		},
	}
}

// newRecordTableCreateRequest returns a new enabled record table with random names that reads the fixture.
func newRecordTableCreateRequest(f *gofakeit.Faker, fixture recordTableFixture) api.RecordTableCreateRequest {
	return api.RecordTableCreateRequest{
		Name:         f.LetterN(12),
		Abbreviation: strings.ToUpper(f.LetterN(2)),
		Enabled:      true,
		Mapping:      fixture.mapping,
	}
}

// breakRecord swims the first heat of the meet with a finish in lane 1 and makes it official,
// so it breaks the records of the enabled tables, and returns the live heat once it is official.
func (h *harness) breakRecord(meet meetFixture) domain.LiveHeat {
	h.t.Helper()

	lapCount := h.lapCount(meet)
	h.Device.Send(h.t,
		omega.FrameData{
			Kind:     omega.KindStart,
			LapCount: lapCount,
			Event:    meet.event.Number,
			Heat:     1,
		},
		omega.FrameData{
			Kind:     omega.KindFinish,
			LapCount: lapCount,
			Event:    meet.event.Number,
			Heat:     1,
			Rank:     1,
			Lane:     1,
			Lap:      lapCount,
			Time:     time.Duration(h.Faker.IntRange(100_000, 200_000)) * 10 * time.Millisecond,
		},
		omega.FrameData{
			Kind:     omega.KindOfficial,
			LapCount: lapCount,
			Event:    meet.event.Number,
			Heat:     1,
		},
	)
	return h.waitForLive(func(heat domain.LiveHeat) bool { return heat.Status == domain.HeatStatusOfficial }, "the heat is official")
}

// lapCount is the number of laps of the meet's event in a pool of the configured length.
func (h *harness) lapCount(m meetFixture) int {
	return m.distance.Length / h.Config.Timing.PoolLength
}

// waitForLive waits until the live heat satisfies condition, since frames are handled in the background.
func (h *harness) waitForLive(condition func(domain.LiveHeat) bool, message string) domain.LiveHeat {
	h.t.Helper()

	var heat domain.LiveHeat
	require.Eventually(h.t, func() bool {
		heat = h.Client.GET("/api/live").Decode[domain.LiveHeat]()
		return condition(heat)
	}, eventuallyTimeout, eventuallyTick, message)
	return heat
}

// newWebhookCreateRequest returns an enabled webhook for the heat updates at the URL with a random name and secret.
func newWebhookCreateRequest(f *gofakeit.Faker, webhookURL string) api.WebhookCreateRequest {
	return api.WebhookCreateRequest{
		Name: f.Word(),
		URL:  webhookURL,
		Events: []string{
			"heat.updated",
		},
		Enabled:       true,
		Secret:        "whsec_" + base64.StdEncoding.EncodeToString([]byte(f.LetterN(32))),
		SkipTLSVerify: f.Bool(),
	}
}
