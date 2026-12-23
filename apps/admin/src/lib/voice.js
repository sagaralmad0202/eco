import { useCallback, useEffect, useRef, useState } from 'react'

const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition
const LANGUAGE = 'en-IN'

/** Firefox cannot turn speech into text. There the admin types. */
export const canListen = Boolean(Recognition)

const PROBLEMS = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in your browser, then try again.',
  'service-not-allowed': 'Speech is turned off in this browser. You can type instead.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'I did not hear anything. Try again.',
  network: 'Speech needs the internet. Check the connection, or type instead.',
}

/** Turns one spoken question into text. `onText` gets it when the speaker stops. */
export function useListening({ onText, onProblem }) {
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const current = useRef(null)

  const cancel = useCallback(() => {
    current.current?.abort()
    current.current = null
    setListening(false)
    setHeard('')
  }, [])
  useEffect(() => cancel, [cancel])

  const start = () => {
    cancel()
    const recognition = new Recognition()
    let text = ''
    let failed = false
    recognition.lang = LANGUAGE
    recognition.interimResults = true
    recognition.onresult = ({ results }) => {
      text = Array.from(results, (r) => r[0].transcript).join('')
      setHeard(text)
    }
    recognition.onerror = ({ error }) => {
      if (current.current !== recognition || error === 'aborted') return
      failed = true
      onProblem(PROBLEMS[error] ?? 'That did not work. Try again, or type instead.')
    }
    recognition.onend = () => {
      if (current.current !== recognition) return // cancelled, or a newer one is listening
      current.current = null
      setListening(false)
      setHeard('')
      if (text.trim()) onText(text.trim())
      else if (!failed) onProblem(PROBLEMS['no-speech'])
    }
    current.current = recognition
    recognition.start()
    setListening(true)
  }

  /** Done speaking: what was heard so far is sent. */
  const finish = () => current.current?.stop()

  return { listening, heard, start, finish, cancel }
}

/** An Indian English voice when the device has one, else its usual English. */
function voice() {
  const voices = speechSynthesis.getVoices()
  const of = (language) => voices.find((v) => v.lang.replace('_', '-') === language)
  return of(LANGUAGE) ?? of('en-GB') ?? voices.find((v) => v.lang.startsWith('en')) ?? null
}

/** Reads an answer aloud. */
export function speak(text, onEnd) {
  if (!globalThis.speechSynthesis) return onEnd()
  speechSynthesis.cancel()
  const speech = new SpeechSynthesisUtterance(text)
  speech.lang = LANGUAGE
  speech.voice = voice()
  speech.onend = onEnd
  speech.onerror = onEnd
  speechSynthesis.speak(speech)
}
export const stopSpeaking = () => globalThis.speechSynthesis?.cancel()
