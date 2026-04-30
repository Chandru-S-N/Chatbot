// ============================================================
//  ShopMind AI — Voice Input (Web Speech API)
// ============================================================

let recognition = null;
let isRecording = false;

function initVoice(onResult, onError) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    onError('Voice input is not supported in this browser. Try Chrome or Edge.');
    return false;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  recognition.onresult = (event) => {
    const transcript = Array.from(event.results)
      .map(r => r[0].transcript)
      .join('');
    const isFinal = event.results[event.results.length - 1].isFinal;
    onResult(transcript, isFinal);
  };

  recognition.onerror = (event) => {
    isRecording = false;
    updateVoiceBtn(false);
    if (event.error !== 'aborted') onError(`Voice error: ${event.error}`);
  };

  recognition.onend = () => {
    isRecording = false;
    updateVoiceBtn(false);
  };

  return true;
}

function toggleVoice(onResult, onError) {
  if (isRecording) {
    recognition?.stop();
    isRecording = false;
    updateVoiceBtn(false);
    return;
  }

  if (!recognition) {
    const ok = initVoice(onResult, onError);
    if (!ok) return;
  }

  try {
    recognition.start();
    isRecording = true;
    updateVoiceBtn(true);
  } catch (e) {
    onError('Could not start voice recognition. Try again.');
  }
}

function updateVoiceBtn(recording) {
  const btn = document.getElementById('voiceBtn');
  if (!btn) return;
  btn.classList.toggle('recording', recording);
  btn.title = recording ? 'Click to stop recording' : 'Click to speak';
  btn.innerHTML = recording ? '⏹️' : '🎙️';
}

function setVoiceLang(lang) {
  if (recognition) recognition.lang = lang;
}
