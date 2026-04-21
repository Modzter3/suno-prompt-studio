import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const transcriptPath =
  process.argv[2] ||
  path.join(
    process.env.USERPROFILE || "",
    ".cursor",
    "projects",
    "empty-window",
    "agent-transcripts",
    "5193162c-82ab-4d63-b32c-0009338c5c2b",
    "5193162c-82ab-4d63-b32c-0009338c5c2b.jsonl"
  );

if (!fs.existsSync(transcriptPath)) {
  console.error("Transcript not found:", transcriptPath);
  process.exit(1);
}

const line = fs.readFileSync(transcriptPath, "utf8").split("\n")[0];
const row = JSON.parse(line);
const text = row.message.content[0].text;
const start = text.indexOf("<!DOCTYPE html>");
const end = text.lastIndexOf("</html>");
if (start === -1 || end === -1) {
  console.error("Could not find HTML boundaries in transcript");
  process.exit(1);
}
let html = text.slice(start, end + "</html>".length);

/** Strip Poe model tags from prompt strings */
function stripPoeTags(s) {
  return s
    .replace(/@Gemini-3-Flash\s+/gi, "")
    .replace(/@Claude-Sonnet-4\.5\s+/gi, "");
}

html = stripPoeTags(html);

const shim = `
<script>
/* OpenRouter bridge — replaces Poe client */
window.__openRouterComplete = async function (tier, userContent) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tier: tier,
      messages: [{ role: "user", content: userContent }],
    }),
  });
  const data = await res.json().catch(function () { return {}; });
  if (!res.ok) {
    throw new Error(data.error || res.statusText || "API error");
  }
  return data.content || "";
};
</script>
`;

html = html.replace("</head>", shim + "\n</head>");

// Replace atmosphere handler + request
html = html.replace(
  /window\.Poe\.registerHandler\('atmosphere-handler',[\s\S]*?^\s*\}\);/m,
  `window.__atmosphereHandler = function (result, context) {
            var msg = result;
            if (msg.error) {
                atmosphereFallback(context);
                return;
            }
            try {
                var cleaned = msg.content.replace(/\\\`\\\`\\\`json\\s*/gi, '').replace(/\\\`\\\`\\\`\\s*/gi, '').trim();
                var data = JSON.parse(cleaned);
                var themeText = (data.theme || '').trim();
                var songText = (data.reference_song || '').trim();

                if (context.mode === 'single') {
                    var subjectEl = document.getElementById('subjectInput');
                    var songEl = document.getElementById('songInput');
                    if (!context.themeLocked && themeText) {
                        subjectEl.value = themeText;
                        subjectEl.classList.remove('ai-thinking');
                        subjectEl.classList.remove('field-flash');
                        void subjectEl.offsetWidth;
                        subjectEl.classList.add('field-flash');
                    }
                    if (!context.songLocked && songText) {
                        songEl.value = songText;
                        songEl.classList.remove('ai-thinking');
                        songEl.classList.remove('field-flash');
                        void songEl.offsetWidth;
                        songEl.classList.add('field-flash');
                    }
                    checkBiblicalTheme();
                    showRandomPreview(context.artist, themeText || subjectEl.value, songText || songEl.value, {
                        artist: context.artistLocked, theme: context.themeLocked, song: context.songLocked
                    });
                } else if (context.mode === 'album') {
                    var conceptEl = document.getElementById('albumConceptInput');
                    var themeEl = document.getElementById('albumThemeInput');
                    if (!context.conceptLocked && themeText) {
                        conceptEl.value = themeText;
                        conceptEl.classList.remove('ai-thinking');
                        conceptEl.classList.remove('field-flash');
                        void conceptEl.offsetWidth;
                        conceptEl.classList.add('field-flash');
                    }
                    if (!context.themeLocked && songText) {
                        themeEl.value = data.album_theme || songText;
                        themeEl.classList.remove('ai-thinking');
                        themeEl.classList.remove('field-flash');
                        void themeEl.offsetWidth;
                        themeEl.classList.add('field-flash');
                    }
                }
            } catch (e) {
                atmosphereFallback(context);
            }
            atmospherePending = false;
        };`
);

html = html.replace(
  /function requestAiAtmosphere\(mood, genreList, artist, context\) \{[\s\S]*?^\s*\}/m,
  `function requestAiAtmosphere(mood, genreList, artist, context) {
            atmospherePending = true;
            var biblicalNote = context.biblicalMode ? ' The song should have a Hebrew Israelite / biblical perspective.' : '';
            var artistNote = artist ? ' The chosen artist is ' + artist + '.' : '';
            var instrumentNote = context.instruments && context.instruments.length > 0 ? '\\nInstruments: ' + context.instruments.join(', ') : '';
            var bannedThemeNote = ' AVOID generic AI themes like: unrequited love, broken hearts, chasing dreams, escaping reality, finding myself, rise above, triumph over adversity, YOLO vibes, soulmates/forever love, rebellious outsider, underdog story, good old days nostalgia. Instead suggest SPECIFIC, UNUSUAL, LIVED-IN themes with concrete details.';
            var prompt = 'You are a music curator AI. Given this mood and genre, suggest a perfect song THEME (a vivid 5-15 word concept for what the song should be about) and a real REFERENCE SONG (Artist - Song Title) that captures this exact vibe.' + biblicalNote + artistNote + bannedThemeNote +
                '\\n\\nMood: ' + mood +
                '\\nGenre(s): ' + genreList.join(', ') + instrumentNote +
                '\\n\\nRespond ONLY with JSON, no explanation:\\n{"theme": "...", "reference_song": "Artist - Song Title"}';

            if (context.mode === 'album') {
                prompt = 'You are a music curator AI. Given this mood and genre, suggest a perfect ALBUM CONCEPT (a vivid 5-15 word high-level concept for the album) and an ALBUM THEME (a more specific emotional/narrative thread).' + biblicalNote + artistNote + bannedThemeNote +
                    '\\n\\nMood: ' + mood +
                    '\\nGenre(s): ' + genreList.join(', ') + instrumentNote +
                    '\\n\\nRespond ONLY with JSON, no explanation:\\n{"theme": "...", "album_theme": "..."}';
            }

            window.__openRouterComplete('fast', prompt).then(function (content) {
                window.__atmosphereHandler({ content: content }, context);
            }).catch(function () {
                atmosphereFallback(context);
            });
        }`
);

// sendGeneration: replace try block body
html = html.replace(
  /async function sendGeneration\(mode, btn\) \{[\s\S]*?try \{[\s\S]*?\} catch \(err\) \{[\s\S]*?\}\s*\}/m,
  `async function sendGeneration(mode, btn) {
            const artistName = document.getElementById('artistInput').value.trim();
            if (!artistName) {
                showCustomModal('Please enter an artist name or hit 🎲 Randomize!');
                return;
            }

            const originalText = btn.innerHTML;
            btn.innerHTML = '<span class="loading"></span> Cooking up a hit...';
            btn.disabled = true;

            document.getElementById('randomPreview').classList.remove('active');

            try {
                const userContent = buildPrompt(mode);
                const content = await window.__openRouterComplete('main', userContent);
                handleResponse(content, mode);
                btn.innerHTML = originalText;
                btn.disabled = false;
            } catch (err) {
                showCustomModal('Error: ' + (err.message || err));
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }`
);

// generateAlbumBlueprint - replace Poe register and send
html = html.replace(
  /window\.Poe\.registerHandler\('album-blueprint',[\s\S]*?\}\);\s*\n\s*window\.Poe\.sendUserMessage\(prompt, \{[\s\S]*?\}\)\.catch\(function\(err\)[\s\S]*?\}\);/m,
  `window.__openRouterComplete('main', prompt).then(function (content) {
                btn.disabled = false;
                btn.textContent = '💿 Generate Album Blueprint';
                parseAlbumBlueprint(content);
            }).catch(function (err) {
                btn.disabled = false;
                btn.textContent = '💿 Generate Album Blueprint';
                showCustomModal('Error: ' + err);
            });`
);

// generateSingleTrack - replace handler registration and send
html = html.replace(
  /var handlerName = 'album-track-' \+ idx;\s*window\.Poe\.registerHandler\(handlerName,[\s\S]*?\}\);\s*\n\s*window\.Poe\.sendUserMessage\(trackPrompt, \{[\s\S]*?\}\)\.catch\(function\(err\)[\s\S]*?\}\);/m,
  `window.__openRouterComplete('main', trackPrompt).then(function (content) {
                parseTrackResponse(idx, content);
                card.className = 'track-card generated';
                btnEl.textContent = '✅ Done';
                btnEl.disabled = false;
                document.getElementById('copy-style-' + idx).style.display = '';
                document.getElementById('copy-lyrics-' + idx).style.display = '';
                document.getElementById('toggle-' + idx).style.display = '';
                updateAlbumProgress();
            }).catch(function (err) {
                card.className = 'track-card';
                btnEl.disabled = false;
                btnEl.textContent = '✨ Generate Track';
                showCustomModal('Error: ' + err);
            });`
);

// executeAiPrompt - replace registerHandler and sendUserMessage
html = html.replace(
  /window\.Poe\.registerHandler\(handlerName,[\s\S]*?\}\);\s*\n\s*try \{[\s\S]*?await window\.Poe\.sendUserMessage\(systemPrompt, \{[\s\S]*?\}\);[\s\S]*?\} catch \(err\) \{[\s\S]*?\}\s*\}/m,
  `try {
                const cleanedRaw = await window.__openRouterComplete('fast', systemPrompt);
                var msg = { status: 'complete', content: cleanedRaw };

                try {
                    var cleaned = msg.content.replace(/\\\`\\\`\\\`json\\s*/gi, '').replace(/\\\`\\\`\\\`\\s*/gi, '').trim();
                    var data = JSON.parse(cleaned);

                    statusEl.textContent = '✦ Applying settings...';
                    applyAiPromptResult(data, isAlbum);

                    statusEl.textContent = '✔ Vision locked in! Auto-generating...';
                    statusEl.className = 'ai-prompt-status done';
                    goBtn.disabled = false;
                    goBtn.textContent = '⚡ Go';

                    setTimeout(function() {
                        if (isAlbum) {
                            generateAlbumBlueprint();
                        } else {
                            generateLyrics();
                        }
                    }, 600);

                } catch (e) {
                    statusEl.textContent = '✖ AI response parse error — try again';
                    statusEl.className = 'ai-prompt-status error';
                    goBtn.disabled = false;
                    goBtn.textContent = '⚡ Go';
                }
            } catch (err) {
                statusEl.textContent = '✖ Error: ' + err.message;
                statusEl.className = 'ai-prompt-status error';
                goBtn.disabled = false;
                goBtn.textContent = '⚡ Go';
            }`
);

const outPath = path.join(root, "public", "studio.html");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, "utf8");
console.log("Wrote", outPath, "(" + html.length + " chars)");
