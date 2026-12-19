// Voix de la mort (port de SpeechHelper.kt) via la synthèse vocale du navigateur.

const SWEAR_WORDS = ['Puteputepute', 'Putain', 'merde', 'connard', 'salope'];

export class SpeechHelper {
  constructor(audio) {
    this.audio = audio;
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    this.voice = null;
    this.token = 0;
    this.primed = false;
    this.lastStatus = '';
    this.tts = null;
    this.kidMode = true; // mode enfant : pas de voix, voir main.js
    // Dans l'aperçu d'artefact, la synthèse du navigateur est bloquée : on passe par la voix proposée par la page d'accueil de l'artefact
    try { window.claude?.use?.('tts')?.then((t) => { this.tts = t; }).catch(() => {}); } catch { /* ignore */ }
    if (this.supported) {
      this._pickVoice();
      // Les voix se chargent de façon asynchrone sur la plupart des navigateurs
      window.speechSynthesis.addEventListener?.('voiceschanged', () => this._pickVoice());
    }
  }

  _pickVoice() {
    try {
      const voices = window.speechSynthesis.getVoices();
      this.voice = voices.find((v) => /^fr[-_]FR/i.test(v.lang))
        || voices.find((v) => /^fr/i.test(v.lang))
        || null;
    } catch { this.voice = null; }
  }

  /** À appeler dans un geste utilisateur (tap) : « réveille » la synthèse vocale (iOS, Android, Chrome). */
  prime() {
    if (!this.supported || this.primed) return;
    this.primed = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.lang = 'fr-FR';
      window.speechSynthesis.speak(u);
    } catch { /* ignore */ }
  }

  /** Un seul mot, tiré au hasard parmi les 5 (jamais le même deux fois de suite), à chaque vie perdue ; la musique est écrasée tant que la voix parle. */
  _randomWord() {
    let i = Math.floor(Math.random() * SWEAR_WORDS.length);
    if (i === this.lastWord) i = (i + 1 + Math.floor(Math.random() * (SWEAR_WORDS.length - 1))) % SWEAR_WORDS.length;
    this.lastWord = i;
    return SWEAR_WORDS[i] + '.';
  }

  speakDeathPhrase(text = this._randomWord()) {
    if (this.kidMode) return; // mode enfant : on ne dit pas les mots
    const my = ++this.token;
    let finished = false;
    let started = false;
    const finish = () => {
      if (finished || my !== this.token) return;
      finished = true;
      this.audio.resumeAfterSpeech();
    };

    this.audio.pauseForSpeech();

    if (this.tts) {
      this.lastStatus = 'ok (voix de l\'aperçu)';
      setTimeout(finish, 15000);
      this.tts.speak(text, { language: 'fr', rate: 1.05 })
        .then(() => finish())
        .catch((e) => {
          this.lastStatus = `Voix de l'aperçu refusée : ${e?.code || 'inconnue'}`;
          if (my === this.token) this.audio.playBleep?.();
          finish();
        });
      return;
    }

    if (!this.supported) {
      this.lastStatus = 'Synthèse vocale indisponible dans ce navigateur';
      this.audio.playBleep?.();
      setTimeout(finish, 1800);
      return;
    }

    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) synth.cancel();
      if (synth.paused) synth.resume();
      if (!this.voice) this._pickVoice();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      if (this.voice) u.voice = this.voice;
      u.pitch = 1.25;
      u.rate = 1.05;
      u.volume = 1.0;
      u.onstart = () => { started = true; this.lastStatus = 'ok'; };
      u.onend = finish;
      u.onerror = (e) => {
        this.lastStatus = `Erreur de voix : ${e?.error || 'inconnue'}`;
        if (!started) this.audio.playBleep?.();
        finish();
      };
      // Chrome avale parfois un speak() lancé juste après cancel() : on laisse respirer 80 ms
      setTimeout(() => { if (my === this.token) synth.speak(u); }, 80);
      // Si rien ne démarre en 1,5 s, la voix est bloquée : on rend la musique et on fait un bip de censure
      setTimeout(() => {
        if (my === this.token && !started && !finished) {
          this.lastStatus = 'La voix ne démarre pas (bloquée par le navigateur ?)';
          this.audio.playBleep?.();
          finish();
        }
      }, 1500);
      setTimeout(finish, 12000); // garde-fou si l'événement de fin n'arrive jamais
    } catch {
      this.lastStatus = 'Erreur de synthèse vocale';
      finish();
    }
  }

  /** Bouton « Tester la voix » (réglages) : renvoie un court message d'état. */
  test() {
    if (this.kidMode) return 'Mode enfant activé : la voix est coupée. Touchez l\'icône bébé pour la rendre.';
    if (this.tts) { this.speakDeathPhrase('Test. Un, deux, trois.'); return 'Voix de l\'aperçu (Claude)'; }
    if (!this.supported) return 'Synthèse vocale indisponible dans ce navigateur.';
    this._pickVoice();
    this.primed = true;
    this.speakDeathPhrase('Test. Un, deux, trois.');
    const v = this.voice ? `${this.voice.name} (${this.voice.lang})` : 'aucune voix française trouvée, voix par défaut';
    return `Voix : ${v}`;
  }

  shutdown() {
    this.token++;
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    this.audio.resumeAfterSpeech();
  }
}
