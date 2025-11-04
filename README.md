# 🎙️ Transcript Fixer

A minimal local web app that cleans up transcripts using **AssemblyAI** for transcription and **Gemini 2.5 Pro** for intelligent cleanup.

## Features

- **Three Input Methods**:
  - 📝 **Paste Text**: Clean existing transcripts
  - 📁 **Upload Audio/Video**: Transcribe MP4, MP3, WAV files
  - 🎥 **YouTube URL**: Download and transcribe YouTube videos

- **Smart Cleanup**:
  - Fix spelling, capitalization, punctuation
  - Correct brand names and proper nouns
  - Preserve speaker labels and timestamps
  - Two strictness levels: "Orthography only" or "Orthography + light grammar"

- **Output Options**:
  - Side-by-side raw vs cleaned comparison
  - Detailed corrections table (before → after with reasons)
  - Download as TXT, SRT, VTT

- **Local & Secure**:
  - No hard-coded API keys
  - Keys stored in localStorage (client-side)
  - All processing happens via direct API calls
  - No external database

## Prerequisites

- Node.js (v14 or higher)
- AssemblyAI API key ([Get one here](https://www.assemblyai.com/))
- Google AI (Gemini) API key ([Get one here](https://ai.google.dev/))

## Installation

1. **Clone or navigate to the repository**:
   ```bash
   cd transcript-ai
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the server**:
   ```bash
   npm start
   ```

4. **Open your browser**:
   Navigate to `http://localhost:3000`

## Usage

### First Time Setup

1. When you open the app for the first time, you'll see a **Settings modal**
2. Enter your:
   - AssemblyAI API key
   - Google AI (Gemini) API key
3. Click **Save** - these are stored in your browser's localStorage
4. You can update these anytime by clicking the **⚙️ Settings** button

### Cleaning a Transcript

#### Option A: Paste Existing Text
1. Click the **📝 Paste Text** tab
2. Paste your transcript into the text area
3. Choose strictness level
4. Click **✨ Clean it up**

#### Option B: Upload Audio/Video File
1. Click the **📁 Upload File** tab
2. Choose an MP4, MP3, or WAV file
3. Select strictness level
4. Click **🎤 Transcribe + clean**

#### Option C: YouTube URL
1. Click the **🎥 YouTube URL** tab
2. Paste a YouTube video URL
3. Choose strictness level
4. Click **🎥 Transcribe + clean**

### Understanding Results

- **Raw Transcript** (left): Original text from AssemblyAI or your paste
- **Cleaned Transcript** (right): AI-corrected version
- **Corrections Table**: Lists all changes with reasons and timestamps (when available)
- **Download Buttons**: Get your cleaned transcript in various formats

### Strictness Levels

- **Orthography only**: Only fixes spelling, capitalization, punctuation, and proper nouns
- **Orthography + light grammar**: Also fixes obvious grammar issues while preserving meaning

## API Keys

The app requires two API keys:

1. **AssemblyAI** ([Sign up](https://www.assemblyai.com/)):
   - Used for audio/video transcription
   - Provides speaker labels and timestamps

2. **Google AI (Gemini)** ([Get key](https://ai.google.dev/)):
   - Used for intelligent text cleanup
   - Conservative edits that preserve intent

**Important**: Keys are stored in your browser's localStorage and passed to the backend only when making API calls. They're never saved on the server.

## Project Structure

```
transcript-ai/
├── server.js              # Express backend
├── package.json           # Dependencies
├── public/
│   └── index.html        # Single-page frontend
├── data/                 # Output artifacts (auto-created)
└── uploads/              # Temporary uploads (auto-created)
```

## Technical Details

### Backend (server.js)
- Express server on port 3000
- Routes for text cleaning, file transcription, YouTube transcription
- AssemblyAI integration with polling
- Gemini 2.5 Pro integration for cleanup
- SRT/VTT generation from word timestamps

### Frontend (index.html)
- Single-page app with vanilla JavaScript
- localStorage for API key management
- Three-tab interface for different input methods
- Real-time feedback and loading states
- Responsive design

## Troubleshooting

### "Missing required fields" error
- Make sure you've entered both API keys in the Settings modal

### YouTube download fails
- Some videos may be restricted or unavailable
- Try a different video or use the upload option

### Transcription takes too long
- Large audio/video files can take several minutes
- The app polls AssemblyAI every 3 seconds for updates

### SRT/VTT buttons not showing
- These only appear for transcribed files with word timestamps
- Pasted text won't have timestamps unless it includes them

## Development

To modify the app:

1. **Backend changes**: Edit `server.js`
2. **Frontend changes**: Edit `public/index.html`
3. **Restart**: Stop and run `npm start` again

## License

MIT

## Support

For issues or questions:
- AssemblyAI: [docs.assemblyai.com](https://docs.assemblyai.com)
- Google AI: [ai.google.dev/docs](https://ai.google.dev/docs)

---

Built with ❤️ using AssemblyAI and Gemini 2.5 Pro
