package main

import (
	"archive/zip"
	"bytes"
	"compress/zlib"
	"encoding/binary"
	"encoding/hex"
	"encoding/xml"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"
)

const (
	maxTextReadBytes    = 256 * 1024       // 256 KB cap per text/code file
	maxOfficeSizeBytes  = 16 * 1024 * 1024 // 16 MB cap for DOCX/PPTX/XLSX zip safety
	maxPDFReadBytes     = 2 * 1024 * 1024  // 2 MB probe cap for PDF
	maxLargeDocSize     = 5 * 1024 * 1024  // > 5MB data/non-doc files treated as metadata-only
	maxDeepDigestRunes  = 1150             // hard per-file rune cap fed into AI Map stage
)

type ExtractedDoc struct {
	Outline    []OutlineItem
	Excerpt    string
	BodySample string   // normalized plain text sample for MinHash / TF-IDF / mention detection
	RawLinks   []string // relative paths, wikilinks, or import targets
}

// DeepDigest is a richer, size-bounded document skeleton built on demand for the AI Galaxy Map stage.
type DeepDigest struct {
	Readable      bool
	BinaryOrMedia bool
	LargeDoc      bool
	Outlines      []string
	Text          string
}

var (
	mdLinkRe    = regexp.MustCompile(`!?\[[^\]]*\]\(([^)#\s]+)`)
	wikiLinkRe  = regexp.MustCompile(`\[\[([^\]|#]+)`)
	jsImportRe  = regexp.MustCompile(`(?:import|from|require)\s*\(?['"]([^'"]+)['"]`)
	goImportRe  = regexp.MustCompile(`^\s*(?:import\s+)?"([^"]+)"`)
	pyImportRe  = regexp.MustCompile(`^\s*(?:from|import)\s+([a-zA-Z0-9_\.]+)`)
	codeSymRe   = regexp.MustCompile(`^\s*(?:export\s+)?(?:async\s+)?(?:func|function|class|interface|type|struct|def)\s+([A-Za-z_][A-Za-z0-9_]*)`)
	pdfTextRe   = regexp.MustCompile(`\(([^()\\]{3,180})\)`)
	pdfHexRe    = regexp.MustCompile(`<([0-9A-Fa-f]{8,400})>`)
	pdfTitleRe  = regexp.MustCompile(`/Title\s*\(([^()\\]{2,140})\)`)
	pdfSubjRe   = regexp.MustCompile(`/Subject\s*\(([^()\\]{2,140})\)`)
	slideNumRe  = regexp.MustCompile(`slide(\d+)\.xml$`)
	htmlTagRe   = regexp.MustCompile(`<[^>]+>`)
)

func isReadableDocExt(ext string) bool {
	switch ext {
	case ".md", ".markdown", ".mdx", ".txt", ".rst", ".org", ".tex",
		".docx", ".pptx", ".xlsx", ".pdf",
		".go", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".rs", ".java", ".kt", ".sql",
		".c", ".cpp", ".cc", ".h", ".hpp", ".cs", ".vue", ".svelte", ".sh", ".ps1", ".bat",
		".json", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".csv", ".html", ".htm", ".xml":
		return true
	}
	return false
}

func isStructuredDocumentExt(ext string) bool {
	switch ext {
	case ".md", ".markdown", ".mdx", ".txt", ".rst", ".org", ".tex",
		".docx", ".pptx", ".xlsx", ".pdf", ".html", ".htm":
		return true
	}
	return false
}

func extractDocument(absPath, ext string, size int64) ExtractedDoc {
	switch ext {
	case ".md", ".markdown", ".mdx":
		return extractMarkdown(absPath)
	case ".docx":
		if size <= maxOfficeSizeBytes {
			return extractDocx(absPath)
		}
	case ".pptx":
		if size <= maxOfficeSizeBytes {
			return extractPptx(absPath)
		}
	case ".xlsx":
		if size <= maxOfficeSizeBytes {
			return extractXlsx(absPath)
		}
	case ".pdf":
		return extractPDF(absPath)
	case ".go", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".rs", ".java", ".kt", ".sql",
		".c", ".cpp", ".cc", ".h", ".hpp", ".cs", ".vue", ".svelte", ".sh", ".ps1":
		return extractCode(absPath, ext)
	case ".html", ".htm":
		return extractHTML(absPath)
	case ".txt", ".rst", ".org", ".tex", ".json", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".csv", ".xml":
		if size <= maxLargeDocSize {
			return extractPlainText(absPath)
		}
	}
	return ExtractedDoc{}
}

// extractDeepDigest builds a structured, token-safe digest (<= 1150 runes) for AI deep comprehension.
// Media/binary/oversized data files return BinaryOrMedia=true with 0 body text.
func extractDeepDigest(absPath, ext string, size int64) DeepDigest {
	if !isReadableDocExt(ext) {
		return DeepDigest{Readable: false, BinaryOrMedia: true}
	}
	// Oversized non-document data files (e.g. >5MB JSON/CSV/SQL dumps) stay metadata-only
	if !isStructuredDocumentExt(ext) && size > maxLargeDocSize {
		return DeepDigest{Readable: false, BinaryOrMedia: true, LargeDoc: true}
	}

	largeDoc := false
	if (ext == ".docx" || ext == ".pptx" || ext == ".xlsx") && size > maxOfficeSizeBytes {
		return DeepDigest{Readable: false, BinaryOrMedia: true, LargeDoc: true}
	}
	if ext == ".pdf" && size > maxPDFReadBytes {
		largeDoc = true
	} else if size > maxTextReadBytes {
		largeDoc = true
	}

	doc := extractDocument(absPath, ext, size)
	outlines := make([]string, 0, min(len(doc.Outline), 12))
	for i := 0; i < len(doc.Outline) && i < 12; i++ {
		outlines = append(outlines, doc.Outline[i].Title)
	}

	body := strings.TrimSpace(doc.BodySample)
	if body == "" {
		body = strings.TrimSpace(doc.Excerpt)
	}
	if body == "" && len(outlines) == 0 {
		return DeepDigest{Readable: false, BinaryOrMedia: true, LargeDoc: largeDoc}
	}

	// Build head + middle/tail skeleton so AI sees both opening context and conclusions
	text := buildHeadTailSkeleton(body, maxDeepDigestRunes)
	return DeepDigest{
		Readable: true,
		LargeDoc: largeDoc,
		Outlines: outlines,
		Text:     text,
	}
}

func buildHeadTailSkeleton(body string, maxRunes int) string {
	r := []rune(strings.TrimSpace(body))
	if len(r) <= maxRunes {
		return string(r)
	}
	headLen := (maxRunes * 72) / 100
	tailLen := maxRunes - headLen - 10
	if tailLen < 80 {
		return string(r[:maxRunes]) + "…"
	}
	head := strings.TrimSpace(string(r[:headLen]))
	tail := strings.TrimSpace(string(r[len(r)-tailLen:]))
	return head + "\n…[中段省略]…\n" + tail
}

func readHeadBytes(absPath string, limit int64) ([]byte, error) {
	f, err := os.Open(absPath)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return io.ReadAll(io.LimitReader(f, limit))
}

func extractMarkdown(absPath string) ExtractedDoc {
	raw, err := readHeadBytes(absPath, maxTextReadBytes)
	if err != nil || !utf8.Valid(raw) {
		return ExtractedDoc{}
	}
	text := string(raw)
	lines := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")

	var out ExtractedDoc
	var bodyLines []string
	inCode := false

	for _, line := range lines {
		trim := strings.TrimSpace(line)
		if strings.HasPrefix(trim, "```") {
			inCode = !inCode
			continue
		}
		if inCode {
			continue
		}
		if strings.HasPrefix(trim, "#") {
			lvl := 0
			for lvl < len(trim) && trim[lvl] == '#' {
				lvl++
			}
			if lvl >= 1 && lvl <= 4 && lvl < len(trim) && trim[lvl] == ' ' {
				title := strings.TrimSpace(trim[lvl+1:])
				if title != "" && len(out.Outline) < 16 {
					out.Outline = append(out.Outline, OutlineItem{Level: lvl, Title: truncateRunes(title, 64)})
				}
			}
		}
		for _, m := range mdLinkRe.FindAllStringSubmatch(line, -1) {
			link := strings.TrimSpace(m[1])
			if link != "" && !strings.HasPrefix(link, "http://") && !strings.HasPrefix(link, "https://") && !strings.HasPrefix(link, "mailto:") {
				out.RawLinks = append(out.RawLinks, link)
			}
		}
		for _, m := range wikiLinkRe.FindAllStringSubmatch(line, -1) {
			if target := strings.TrimSpace(m[1]); target != "" {
				out.RawLinks = append(out.RawLinks, target)
			}
		}
		if trim != "" && !strings.HasPrefix(trim, "---") && !strings.HasPrefix(trim, "![") {
			cleaned := strings.TrimLeft(trim, "#>* -")
			if cleaned != "" {
				bodyLines = append(bodyLines, cleaned)
			}
		}
	}

	out.Excerpt = buildHeadTailExcerpt(bodyLines, 160)
	out.BodySample = truncateRunes(strings.Join(bodyLines, "\n"), 6000)
	return out
}

func extractDocx(absPath string) ExtractedDoc {
	zr, err := zip.OpenReader(absPath)
	if err != nil {
		return ExtractedDoc{}
	}
	defer zr.Close()

	var docXML []byte
	for _, f := range zr.File {
		if f.Name == "word/document.xml" {
			rc, err := f.Open()
			if err != nil {
				return ExtractedDoc{}
			}
			docXML, _ = io.ReadAll(io.LimitReader(rc, 2*1024*1024))
			rc.Close()
			break
		}
	}
	if len(docXML) == 0 {
		return ExtractedDoc{}
	}

	var out ExtractedDoc
	var paras []string
	dec := xml.NewDecoder(bytes.NewReader(docXML))
	inP := false
	inT := false
	curStyle := ""
	var curBuf strings.Builder

	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "p":
				inP = true
				curStyle = ""
				curBuf.Reset()
			case "pStyle":
				if inP {
					for _, a := range t.Attr {
						if a.Name.Local == "val" {
							curStyle = a.Value
						}
					}
				}
			case "t":
				if inP {
					inT = true
				}
			}
		case xml.CharData:
			if inT {
				curBuf.Write(t)
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "t":
				inT = false
			case "p":
				if inP {
					line := strings.TrimSpace(curBuf.String())
					if line != "" {
						paras = append(paras, line)
						if lvl := docxHeadingLevel(curStyle); lvl > 0 && len(out.Outline) < 16 {
							out.Outline = append(out.Outline, OutlineItem{Level: lvl, Title: truncateRunes(line, 64)})
						}
					}
					inP = false
				}
			}
		}
		if len(paras) >= 240 {
			break
		}
	}

	out.Excerpt = buildHeadTailExcerpt(paras, 160)
	out.BodySample = truncateRunes(strings.Join(paras, "\n"), 6000)
	return out
}

func docxHeadingLevel(style string) int {
	lower := strings.ToLower(style)
	switch {
	case strings.Contains(lower, "heading1") || lower == "1" || lower == "title":
		return 1
	case strings.Contains(lower, "heading2") || lower == "2":
		return 2
	case strings.Contains(lower, "heading3") || lower == "3":
		return 3
	case strings.Contains(lower, "heading4") || lower == "4":
		return 4
	default:
		return 0
	}
}

// extractPptx extracts slide titles and text points directly from PPTX ZIP XML (zero external deps).
func extractPptx(absPath string) ExtractedDoc {
	zr, err := zip.OpenReader(absPath)
	if err != nil {
		return ExtractedDoc{}
	}
	defer zr.Close()

	type slideFile struct {
		num int
		f   *zip.File
	}
	var slides []slideFile
	for _, f := range zr.File {
		if strings.HasPrefix(f.Name, "ppt/slides/slide") && strings.HasSuffix(f.Name, ".xml") {
			if m := slideNumRe.FindStringSubmatch(f.Name); len(m) > 1 {
				num, _ := strconv.Atoi(m[1])
				slides = append(slides, slideFile{num: num, f: f})
			}
		}
	}
	sort.Slice(slides, func(i, j int) bool { return slides[i].num < slides[j].num })

	var out ExtractedDoc
	var allLines []string
	for idx, sl := range slides {
		if idx >= 40 {
			break
		}
		rc, err := sl.f.Open()
		if err != nil {
			continue
		}
		data, _ := io.ReadAll(io.LimitReader(rc, 512*1024))
		rc.Close()

		texts := extractXMLTagText(data, "t")
		if len(texts) == 0 {
			continue
		}
		title := truncateRunes(texts[0], 64)
		if len(out.Outline) < 16 {
			out.Outline = append(out.Outline, OutlineItem{Level: 1, Title: title})
		}
		slideSummary := strings.Join(texts[:min(len(texts), 10)], " | ")
		allLines = append(allLines, slideSummary)
	}

	out.Excerpt = buildHeadTailExcerpt(allLines, 160)
	out.BodySample = truncateRunes(strings.Join(allLines, "\n"), 6000)
	return out
}

// extractXlsx extracts workbook sheet names and shared string table headers/values directly from XLSX ZIP XML.
func extractXlsx(absPath string) ExtractedDoc {
	zr, err := zip.OpenReader(absPath)
	if err != nil {
		return ExtractedDoc{}
	}
	defer zr.Close()

	var workbookXML, sharedXML []byte
	for _, f := range zr.File {
		switch f.Name {
		case "xl/workbook.xml":
			if rc, err := f.Open(); err == nil {
				workbookXML, _ = io.ReadAll(io.LimitReader(rc, 256*1024))
				rc.Close()
			}
		case "xl/sharedStrings.xml":
			if rc, err := f.Open(); err == nil {
				sharedXML, _ = io.ReadAll(io.LimitReader(rc, 1024*1024))
				rc.Close()
			}
		}
	}

	var out ExtractedDoc
	var lines []string
	if len(workbookXML) > 0 {
		dec := xml.NewDecoder(bytes.NewReader(workbookXML))
		for {
			tok, err := dec.Token()
			if err != nil {
				break
			}
			if se, ok := tok.(xml.StartElement); ok && se.Name.Local == "sheet" {
				for _, a := range se.Attr {
					if a.Name.Local == "name" && strings.TrimSpace(a.Value) != "" {
						name := truncateRunes(a.Value, 64)
						if len(out.Outline) < 16 {
							out.Outline = append(out.Outline, OutlineItem{Level: 1, Title: "工作表: " + name})
						}
						lines = append(lines, "工作表: "+name)
					}
				}
			}
		}
	}

	if len(sharedXML) > 0 {
		cells := extractXMLTagText(sharedXML, "t")
		seen := make(map[string]struct{})
		var unique []string
		for _, c := range cells {
			if len([]rune(c)) < 2 || len([]rune(c)) > 80 {
				continue
			}
			if _, ok := seen[c]; ok {
				continue
			}
			seen[c] = struct{}{}
			unique = append(unique, c)
			if len(unique) >= 120 {
				break
			}
		}
		if len(unique) > 0 {
			lines = append(lines, "表头与内容关键词: "+strings.Join(unique, " / "))
		}
	}

	out.Excerpt = buildHeadTailExcerpt(lines, 160)
	out.BodySample = truncateRunes(strings.Join(lines, "\n"), 6000)
	return out
}

func extractXMLTagText(xmlData []byte, localTag string) []string {
	dec := xml.NewDecoder(bytes.NewReader(xmlData))
	var out []string
	inTag := false
	var buf strings.Builder
	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			if t.Name.Local == localTag {
				inTag = true
				buf.Reset()
			}
		case xml.CharData:
			if inTag {
				buf.Write(t)
			}
		case xml.EndElement:
			if t.Name.Local == localTag && inTag {
				if s := strings.TrimSpace(buf.String()); s != "" {
					out = append(out, s)
				}
				inTag = false
			}
		}
		if len(out) >= 300 {
			break
		}
	}
	return out
}

// extractPDF extracts metadata (/Title, /Subject), raw text literals, UTF-16BE hex strings,
// and FlateDecode-compressed content streams using pure Go stdlib (compress/zlib).
func extractPDF(absPath string) ExtractedDoc {
	raw, err := readHeadBytes(absPath, maxPDFReadBytes)
	if err != nil || !bytes.HasPrefix(raw, []byte("%PDF")) {
		return ExtractedDoc{}
	}
	text := string(raw)
	var out ExtractedDoc

	if m := pdfTitleRe.FindStringSubmatch(text); len(m) > 1 {
		title := decodePDFLiteral(m[1])
		if len([]rune(title)) >= 2 {
			out.Outline = append(out.Outline, OutlineItem{Level: 1, Title: truncateRunes(title, 64)})
		}
	}
	if m := pdfSubjRe.FindStringSubmatch(text); len(m) > 1 {
		subj := decodePDFLiteral(m[1])
		if len([]rune(subj)) >= 2 {
			out.Outline = append(out.Outline, OutlineItem{Level: 2, Title: truncateRunes(subj, 64)})
		}
	}

	var fragments []string
	seen := make(map[string]struct{})
	addFrag := func(s string) {
		cand := cleanPrintable(s)
		r := []rune(cand)
		if len(r) < 3 || isPDFNoise(cand) {
			return
		}
		if _, ok := seen[cand]; ok {
			return
		}
		seen[cand] = struct{}{}
		fragments = append(fragments, cand)
	}

	// 1. Decompress up to 36 FlateDecode streams and extract text inside BT..ET blocks
	streamCount := 0
	searchFrom := 0
	for streamCount < 36 && len(fragments) < 120 && searchFrom < len(raw) {
		sIdx := bytes.Index(raw[searchFrom:], []byte("stream"))
		if sIdx < 0 {
			break
		}
		pos := searchFrom + sIdx + len("stream")
		if pos < len(raw) && raw[pos] == '\r' {
			pos++
		}
		if pos < len(raw) && raw[pos] == '\n' {
			pos++
		}
		eIdx := bytes.Index(raw[pos:], []byte("endstream"))
		if eIdx < 0 {
			break
		}
		streamBytes := raw[pos : pos+eIdx]
		searchFrom = pos + eIdx + len("endstream")
		if len(streamBytes) < 12 || len(streamBytes) > 512*1024 {
			continue
		}

		// Try zlib decompression (FlateDecode)
		if zr, zerr := zlib.NewReader(bytes.NewReader(streamBytes)); zerr == nil {
			decoded, _ := io.ReadAll(io.LimitReader(zr, 256*1024))
			zr.Close()
			if len(decoded) > 0 && (bytes.Contains(decoded, []byte("Tj")) || bytes.Contains(decoded, []byte("TJ")) || bytes.Contains(decoded, []byte("BT"))) {
				streamCount++
				collectPDFStreamText(string(decoded), addFrag)
			}
		} else if bytes.Contains(streamBytes, []byte("Tj")) || bytes.Contains(streamBytes, []byte("TJ")) {
			streamCount++
			collectPDFStreamText(string(streamBytes), addFrag)
		}
	}

	// 2. Fallback: raw top-level literals / UTF-16BE hex strings if compressed streams yielded little
	if len(fragments) < 8 {
		for _, m := range pdfTextRe.FindAllStringSubmatch(text, 80) {
			addFrag(decodePDFLiteral(m[1]))
			if len(fragments) >= 40 {
				break
			}
		}
		for _, m := range pdfHexRe.FindAllStringSubmatch(text, 60) {
			if decoded := decodePDFHexUTF16(m[1]); decoded != "" {
				addFrag(decoded)
			}
			if len(fragments) >= 50 {
				break
			}
		}
	}

	if len(fragments) > 0 {
		out.Excerpt = truncateRunes(strings.Join(fragments, " "), 160)
		out.BodySample = truncateRunes(strings.Join(fragments, "\n"), 5000)
	}
	return out
}

func collectPDFStreamText(stream string, add func(string)) {
	for _, m := range pdfTextRe.FindAllStringSubmatch(stream, 120) {
		add(decodePDFLiteral(m[1]))
	}
	for _, m := range pdfHexRe.FindAllStringSubmatch(stream, 120) {
		if decoded := decodePDFHexUTF16(m[1]); decoded != "" {
			add(decoded)
		}
	}
}

func decodePDFLiteral(s string) string {
	// Handle UTF-16BE BOM literal (\xfe\xff)
	if len(s) >= 4 && s[0] == 0xfe && s[1] == 0xff {
		return decodeUTF16BE([]byte(s[2:]))
	}
	return cleanPrintable(s)
}

func decodePDFHexUTF16(hexStr string) string {
	if len(hexStr)%2 != 0 {
		hexStr = hexStr[:len(hexStr)-1]
	}
	b, err := hex.DecodeString(hexStr)
	if err != nil || len(b) < 2 {
		return ""
	}
	if len(b) >= 4 && b[0] == 0xfe && b[1] == 0xff {
		return cleanPrintable(decodeUTF16BE(b[2:]))
	}
	// Heuristic: check if even-length bytes look like UTF-16BE CJK/ASCII
	if len(b)%2 == 0 && len(b) >= 4 {
		u16 := decodeUTF16BE(b)
		if looksReadableText(u16) {
			return cleanPrintable(u16)
		}
	}
	if utf8.Valid(b) && looksReadableText(string(b)) {
		return cleanPrintable(string(b))
	}
	return ""
}

func decodeUTF16BE(b []byte) string {
	n := len(b) / 2
	u := make([]uint16, 0, n)
	for i := 0; i+1 < len(b); i += 2 {
		u = append(u, binary.BigEndian.Uint16(b[i:i+2]))
	}
	return string(utf16.Decode(u))
}

func looksReadableText(s string) bool {
	total, good := 0, 0
	for _, r := range s {
		total++
		if unicode.Is(unicode.Han, r) || (r >= 32 && r <= 126) || unicode.IsSpace(r) {
			good++
		}
	}
	return total >= 3 && float64(good)/float64(total) >= 0.8
}

func isPDFNoise(s string) bool {
	lower := strings.ToLower(s)
	if strings.HasPrefix(lower, "http://ns.adobe") || strings.HasPrefix(lower, "uuid:") ||
		strings.Contains(lower, "flatedecode") || strings.Contains(lower, "endobj") ||
		strings.Contains(lower, "adobe") && len(s) < 20 {
		return true
	}
	// Reject strings that are mostly punctuation/symbols
	letters := 0
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.Is(unicode.Han, r) || unicode.IsDigit(r) {
			letters++
		}
	}
	return letters < 2
}

func extractHTML(absPath string) ExtractedDoc {
	raw, err := readHeadBytes(absPath, maxTextReadBytes)
	if err != nil || !utf8.Valid(raw) {
		return ExtractedDoc{}
	}
	plain := htmlTagRe.ReplaceAllString(string(raw), "\n")
	lines := strings.Split(plain, "\n")
	var clean []string
	for _, l := range lines {
		if t := strings.TrimSpace(l); t != "" {
			clean = append(clean, t)
		}
	}
	return ExtractedDoc{
		Excerpt:    buildHeadTailExcerpt(clean, 160),
		BodySample: truncateRunes(strings.Join(clean, "\n"), 5000),
	}
}

func extractCode(absPath, ext string) ExtractedDoc {
	raw, err := readHeadBytes(absPath, maxTextReadBytes)
	if err != nil || !utf8.Valid(raw) {
		return ExtractedDoc{}
	}
	lines := strings.Split(strings.ReplaceAll(string(raw), "\r\n", "\n"), "\n")
	var out ExtractedDoc
	var comments []string

	for i, line := range lines {
		trim := strings.TrimSpace(line)
		if i < 20 && (strings.HasPrefix(trim, "//") || strings.HasPrefix(trim, "#") || strings.HasPrefix(trim, "*")) {
			c := strings.TrimSpace(strings.TrimLeft(trim, "/*# "))
			if c != "" {
				comments = append(comments, c)
			}
		}
		if m := codeSymRe.FindStringSubmatch(line); len(m) > 1 && len(out.Outline) < 16 {
			out.Outline = append(out.Outline, OutlineItem{Level: 1, Title: m[1]})
		}
		switch ext {
		case ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs":
			for _, m := range jsImportRe.FindAllStringSubmatch(line, -1) {
				if strings.HasPrefix(m[1], ".") {
					out.RawLinks = append(out.RawLinks, m[1])
				}
			}
		case ".go":
			if m := goImportRe.FindStringSubmatch(line); len(m) > 1 {
				out.RawLinks = append(out.RawLinks, m[1])
			}
		case ".py":
			if m := pyImportRe.FindStringSubmatch(line); len(m) > 1 {
				out.RawLinks = append(out.RawLinks, strings.ReplaceAll(m[1], ".", "/"))
			}
		}
	}

	if len(comments) > 0 {
		out.Excerpt = truncateRunes(strings.Join(comments, " "), 160)
	} else if len(out.Outline) > 0 {
		names := make([]string, 0, len(out.Outline))
		for _, item := range out.Outline {
			names = append(names, item.Title)
		}
		out.Excerpt = truncateRunes("导出/符号: "+strings.Join(names, ", "), 160)
	}
	out.BodySample = truncateRunes(strings.Join(lines[:min(len(lines), 180)], "\n"), 5000)
	return out
}

func extractPlainText(absPath string) ExtractedDoc {
	raw, err := readHeadBytes(absPath, maxTextReadBytes)
	if err != nil || !utf8.Valid(raw) {
		return ExtractedDoc{}
	}
	lines := strings.Split(strings.ReplaceAll(string(raw), "\r\n", "\n"), "\n")
	var clean []string
	for _, l := range lines {
		if t := strings.TrimSpace(l); t != "" {
			clean = append(clean, t)
		}
	}
	return ExtractedDoc{
		Excerpt:    buildHeadTailExcerpt(clean, 160),
		BodySample: truncateRunes(strings.Join(clean, "\n"), 5000),
	}
}

func buildHeadTailExcerpt(lines []string, maxRunes int) string {
	if len(lines) == 0 {
		return ""
	}
	head := strings.Join(lines[:min(len(lines), 4)], " ")
	if len([]rune(head)) >= maxRunes || len(lines) <= 6 {
		return truncateRunes(head, maxRunes)
	}
	tail := lines[len(lines)-1]
	combined := head + " … " + tail
	return truncateRunes(combined, maxRunes)
}

func cleanPrintable(s string) string {
	var b strings.Builder
	for _, r := range s {
		if unicode.IsPrint(r) && !unicode.IsControl(r) {
			b.WriteRune(r)
		}
	}
	return strings.TrimSpace(b.String())
}

func truncateRunes(s string, max int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= max {
		return string(r)
	}
	return string(r[:max]) + "…"
}

func resolveRelativeTarget(fromRelPath, rawLink string) string {
	rawLink = strings.TrimSpace(rawLink)
	if rawLink == "" {
		return ""
	}
	dir := filepath.Dir(filepath.FromSlash(fromRelPath))
	joined := filepath.Clean(filepath.Join(dir, filepath.FromSlash(rawLink)))
	return filepath.ToSlash(joined)
}
