const express = require('express');
const multer = require('multer');
const axios = require('axios');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const ytdl = require('ytdl-core');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

// Ensure data and uploads directories exist
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// ===========================
// AssemblyAI Transcription
// ===========================
async function transcribeWithAssemblyAI(audioUrl, apiKey) {
  const uploadUrl = await uploadToAssemblyAI(audioUrl, apiKey);
  const transcript = await pollAssemblyAI(uploadUrl, apiKey);
  return transcript;
}

async function uploadToAssemblyAI(audioUrl, apiKey) {
  const response = await axios.post(
    'https://api.assemblyai.com/v2/transcript',
    {
      audio_url: audioUrl,
      speaker_labels: true,
      punctuate: true,
      format_text: true
    },
    {
      headers: {
        authorization: apiKey,
        'content-type': 'application/json'
      }
    }
  );
  return response.data;
}

async function pollAssemblyAI(transcriptData, apiKey) {
  const transcriptId = transcriptData.id;
  const pollingEndpoint = `https://api.assemblyai.com/v2/transcript/${transcriptId}`;

  while (true) {
    const response = await axios.get(pollingEndpoint, {
      headers: { authorization: apiKey }
    });

    const status = response.data.status;

    if (status === 'completed') {
      return response.data;
    } else if (status === 'error') {
      throw new Error(`Transcription failed: ${response.data.error}`);
    }

    await new Promise(resolve => setTimeout(resolve, 3000));
  }
}

// ===========================
// Gemini Cleanup
// ===========================
async function cleanupWithGemini(text, apiKey, strictness = 'orthography') {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });

  const systemPrompt = strictness === 'orthography'
    ? `You are a meticulous transcript copyeditor. Correct ONLY spelling, casing, punctuation, acronyms, and proper nouns (companies, people, products). Preserve meaning and speaker intent exactly. Do NOT change grammar or sentence structure. Do NOT summarize or reorder. Maintain speaker labels and timestamps when present. If unsure about a proper noun, prefer conservative edits.

Return a JSON object with:
{
  "cleaned_text": "the corrected transcript with all fixes applied",
  "corrections": [
    {"before": "original text", "after": "corrected text", "reason": "brief explanation", "timestamp": "if available"}
  ]
}`
    : `You are a meticulous transcript copyeditor. Correct spelling, casing, punctuation, acronyms, and proper nouns (companies, people, products). Also fix obvious grammar issues while preserving meaning and speaker intent. Do NOT summarize or reorder. Maintain speaker labels and timestamps when present. If unsure about a proper noun, prefer conservative edits.

Return a JSON object with:
{
  "cleaned_text": "the corrected transcript with all fixes applied",
  "corrections": [
    {"before": "original text", "after": "corrected text", "reason": "brief explanation", "timestamp": "if available"}
  ]
}`;

  const prompt = `${systemPrompt}

Transcript to clean:
${text}`;

  const result = await model.generateContent(prompt);
  const responseText = result.response.text();

  // Extract JSON from markdown code blocks if present
  let jsonText = responseText;
  const jsonMatch = responseText.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
  if (jsonMatch) {
    jsonText = jsonMatch[1];
  }

  return JSON.parse(jsonText);
}

// ===========================
// SRT/VTT Generation
// ===========================
function generateSRT(transcript) {
  if (!transcript.words || transcript.words.length === 0) {
    return null;
  }

  let srt = '';
  let index = 1;
  const words = transcript.words;
  const wordsPerSegment = 10;

  for (let i = 0; i < words.length; i += wordsPerSegment) {
    const segment = words.slice(i, i + wordsPerSegment);
    const start = segment[0].start;
    const end = segment[segment.length - 1].end;
    const text = segment.map(w => w.text).join(' ');

    srt += `${index}\n`;
    srt += `${formatSRTTime(start)} --> ${formatSRTTime(end)}\n`;
    srt += `${text}\n\n`;
    index++;
  }

  return srt;
}

function generateVTT(transcript) {
  if (!transcript.words || transcript.words.length === 0) {
    return null;
  }

  let vtt = 'WEBVTT\n\n';
  const words = transcript.words;
  const wordsPerSegment = 10;

  for (let i = 0; i < words.length; i += wordsPerSegment) {
    const segment = words.slice(i, i + wordsPerSegment);
    const start = segment[0].start;
    const end = segment[segment.length - 1].end;
    const text = segment.map(w => w.text).join(' ');

    vtt += `${formatVTTTime(start)} --> ${formatVTTTime(end)}\n`;
    vtt += `${text}\n\n`;
  }

  return vtt;
}

function formatSRTTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ms = milliseconds % 1000;

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(ms, 3)}`;
}

function formatVTTTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ms = milliseconds % 1000;

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(ms, 3)}`;
}

function pad(num, size = 2) {
  return String(num).padStart(size, '0');
}

// ===========================
// API Routes
// ===========================

// Clean pasted text
app.post('/api/clean-text', async (req, res) => {
  try {
    const { text, geminiApiKey, strictness } = req.body;

    if (!text || !geminiApiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const result = await cleanupWithGemini(text, geminiApiKey, strictness);

    res.json({
      raw: text,
      cleaned: result.cleaned_text,
      corrections: result.corrections,
      hasTimestamps: false
    });
  } catch (error) {
    console.error('Error cleaning text:', error);
    res.status(500).json({ error: error.message });
  }
});

// Transcribe and clean uploaded file
app.post('/api/transcribe-file', upload.single('file'), async (req, res) => {
  try {
    const { assemblyaiApiKey, geminiApiKey, strictness } = req.body;

    if (!req.file || !assemblyaiApiKey || !geminiApiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // For simplicity, we'll use AssemblyAI's upload endpoint
    // In production, you'd serve the file from your server
    const fileBuffer = fs.readFileSync(req.file.path);

    // Upload file to AssemblyAI
    const uploadResponse = await axios.post(
      'https://api.assemblyai.com/v2/upload',
      fileBuffer,
      {
        headers: {
          authorization: assemblyaiApiKey,
          'content-type': 'application/octet-stream'
        }
      }
    );

    const uploadUrl = uploadResponse.data.upload_url;

    // Transcribe
    const transcript = await transcribeWithAssemblyAI(uploadUrl, assemblyaiApiKey);

    // Clean up
    const rawText = transcript.text;
    const result = await cleanupWithGemini(rawText, geminiApiKey, strictness);

    // Generate SRT/VTT
    const srt = generateSRT(transcript);
    const vtt = generateVTT(transcript);

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      raw: rawText,
      cleaned: result.cleaned_text,
      corrections: result.corrections,
      hasTimestamps: !!transcript.words,
      srt,
      vtt,
      transcript
    });
  } catch (error) {
    console.error('Error transcribing file:', error);
    res.status(500).json({ error: error.message });
  }
});

// Transcribe and clean YouTube URL
app.post('/api/transcribe-youtube', async (req, res) => {
  try {
    const { url, assemblyaiApiKey, geminiApiKey, strictness } = req.body;

    if (!url || !assemblyaiApiKey || !geminiApiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Download YouTube audio
    const videoId = ytdl.getVideoID(url);
    const audioPath = path.join(uploadsDir, `${videoId}.mp3`);

    await new Promise((resolve, reject) => {
      ytdl(url, { quality: 'lowestaudio' })
        .pipe(fs.createWriteStream(audioPath))
        .on('finish', resolve)
        .on('error', reject);
    });

    // Upload to AssemblyAI
    const fileBuffer = fs.readFileSync(audioPath);
    const uploadResponse = await axios.post(
      'https://api.assemblyai.com/v2/upload',
      fileBuffer,
      {
        headers: {
          authorization: assemblyaiApiKey,
          'content-type': 'application/octet-stream'
        }
      }
    );

    const uploadUrl = uploadResponse.data.upload_url;

    // Transcribe
    const transcript = await transcribeWithAssemblyAI(uploadUrl, assemblyaiApiKey);

    // Clean up
    const rawText = transcript.text;
    const result = await cleanupWithGemini(rawText, geminiApiKey, strictness);

    // Generate SRT/VTT
    const srt = generateSRT(transcript);
    const vtt = generateVTT(transcript);

    // Clean up downloaded file
    fs.unlinkSync(audioPath);

    res.json({
      raw: rawText,
      cleaned: result.cleaned_text,
      corrections: result.corrections,
      hasTimestamps: !!transcript.words,
      srt,
      vtt,
      transcript
    });
  } catch (error) {
    console.error('Error transcribing YouTube:', error);
    res.status(500).json({ error: error.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Transcript Fixer running at http://localhost:${PORT}`);
  console.log('📝 No API keys required in .env - enter them in the Settings modal!');
});
