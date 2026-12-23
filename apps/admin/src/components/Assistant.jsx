import {
  ArrowUpOutlined,
  AudioOutlined,
  CheckCircleFilled,
  CloseOutlined,
  DeleteOutlined,
  RightOutlined,
  SoundOutlined,
} from '@ant-design/icons'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import api from '../lib/api'
import { useApi } from '../lib/useApi'
import { canListen, speak, stopSpeaking, useListening } from '../lib/voice'
import { Button, IconButton } from './ui'

const NAME = 'Mira'
const IDEAS = ['How are sales this week?', 'What needs my attention?', 'Which sizes are sold out?', 'Open cancelled orders']
const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'
// The server keeps nothing, so each question brings the conversation along.
const REMEMBER = 12

let lastId = 0
const message = (role, text, more) => ({ id: ++lastId, role, text, ...more })

/** Mira's face: rings while it listens or speaks, a turning light while it thinks. */
function Orb({ mood = 'calm', className = 'size-8' }) {
  return (
    <span aria-hidden data-mood={mood} className={`orb ${className}`}>
      <span className="orb-light" />
    </span>
  )
}

/** A change that Mira prepared. Nothing is saved before Confirm. */
function ActionCard({ action, state, error, onConfirm, onCancel }) {
  return (
    <section aria-label={action.title} className="animate-rise rounded-card border border-line-strong p-4">
      <h3 className="text-base/6 font-semibold">{action.title}</h3>
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
        {action.lines.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-fg-secondary">{name}</dt>
            <dd className="text-right font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {action.warning && <p className="mt-3 rounded-md bg-warning-surface p-3 text-warning">{action.warning}</p>}
      {error && (
        <p role="alert" className="mt-3 text-danger">
          {error}
        </p>
      )}
      {state === 'done' && (
        <p className="mt-3 flex items-center gap-2 font-medium text-success">
          <CheckCircleFilled className="size-4.5" aria-hidden />
          {action.sample ? 'Sample only, nothing was saved' : 'Saved'}
        </p>
      )}
      {state === 'cancelled' && <p className="mt-3 text-fg-secondary">Not changed</p>}
      {(state === 'waiting' || state === 'saving') && (
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onCancel} disabled={state === 'saving'}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm} busy={state === 'saving'}>
            {state === 'saving' ? 'Saving…' : 'Confirm'}
          </Button>
        </div>
      )}
    </section>
  )
}

function Found({ cards }) {
  return (
    <ul className="animate-rise overflow-hidden rounded-card border border-line">
      {cards.map((card, i) => {
        const content = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{card.title}</span>
              <span className="block truncate text-[13px] text-fg-secondary">{card.detail}</span>
            </span>
            {card.to && <RightOutlined className="size-3.5 shrink-0 text-fg-tertiary" aria-hidden />}
          </>
        )
        const row = 'flex items-center gap-3 px-3.5 py-2.5'
        return (
          <li key={i} className="border-b border-line last:border-0">
            {card.to ? (
              <Link to={card.to} className={`${row} transition-colors hover:bg-surface-muted`}>
                {content}
              </Link>
            ) : (
              <span className={row}>{content}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Panel({ messages, setMessages, onClose }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { data: status, error: statusError } = useApi('/admin/assistant')
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [problem, setProblem] = useState('')
  const request = useRef(null)
  const input = useRef(null)
  const end = useRef(null)

  const change = (id, more) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...more } : m)))
  const say = (words) => {
    setSpeaking(true)
    speak(words, () => setSpeaking(false))
  }
  const hush = () => {
    stopSpeaking()
    setSpeaking(false)
  }

  const ask = async (question, { aloud = false } = {}) => {
    hush()
    setProblem('')
    setText('')
    // A card from an earlier question no longer counts.
    const before = messages.map((m) => (m.state === 'waiting' ? { ...m, state: 'cancelled' } : m))
    const next = [...before, message('user', question)]
    setMessages(next)
    setThinking(true)
    const control = new AbortController()
    request.current = control
    try {
      const history = next.slice(-REMEMBER).map(({ role, text: words }) => ({ role, text: words.slice(0, 2000) }))
      const answer = await api.post(
        '/admin/assistant',
        { messages: history, page: pathname },
        { signal: control.signal, timeout: 50_000 },
      )
      const { reply, cards, action, open } = answer
      setMessages((list) => [...list, message('assistant', reply, { cards, action, state: action ? 'waiting' : undefined })])
      if (aloud) say(reply)
      if (open) navigate(open)
    } catch (error) {
      if (!control.signal.aborted) setProblem(error.message)
    } finally {
      if (request.current === control) {
        request.current = null
        setThinking(false)
      }
    }
  }

  const confirm = async ({ id, action }) => {
    hush()
    change(id, { state: 'saving', error: '' })
    try {
      if (!action.sample) await api[action.method](action.path, action.body)
      change(id, { state: 'done' })
      setMessages((list) => [
        ...list,
        message('assistant', action.sample ? 'Done: this was only a sample.' : `Done: ${action.done}`),
      ])
    } catch (error) {
      change(id, { state: 'waiting', error: error.message })
    }
  }

  const { listening, heard, start, finish, cancel } = useListening({
    onText: (words) => ask(words, { aloud: true }),
    onProblem: setProblem,
  })

  useEffect(() => {
    input.current.focus()
    return () => {
      request.current?.abort()
      stopSpeaking()
    }
  }, [])
  useEffect(() => {
    end.current.scrollIntoView?.({ block: 'end' })
  }, [messages, thinking, problem, listening])

  const off = Boolean(statusError) || status?.ready === false
  const busy = thinking || messages.some((m) => m.state === 'saving')
  const mood = listening ? 'listening' : thinking ? 'thinking' : speaking ? 'speaking' : 'calm'
  const submit = (event) => {
    event.preventDefault()
    if (text.trim() && !busy && !off) ask(text.trim())
  }
  const microphone = () => {
    if (listening) return finish()
    hush()
    setProblem('')
    start()
  }

  return (
    <section
      role="dialog"
      aria-label={`${NAME}, your assistant`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        if (listening) cancel()
        else onClose()
      }}
      className="fixed inset-x-2 bottom-2 z-30 flex h-[min(40rem,calc(100dvh-5rem))] animate-rise flex-col rounded-xl border border-line bg-surface-raised shadow-dialog sm:right-4 sm:bottom-4 sm:left-auto sm:w-100 xl:h-[min(42rem,calc(100dvh-7rem))]"
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Orb mood={mood} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base/5 font-semibold">{NAME}</h2>
          <p role="status" className="text-[13px] text-fg-secondary">
            {{ listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…', calm: 'Your shop assistant' }[mood]}
          </p>
        </div>
        {speaking && <IconButton icon={SoundOutlined} label="Stop speaking" onClick={hush} />}
        {messages.length > 0 && !busy && (
          <IconButton
            icon={DeleteOutlined}
            label="Clear the conversation"
            onClick={() => {
              hush()
              setProblem('')
              setMessages([])
              input.current.focus()
            }}
          />
        )}
        <IconButton icon={CloseOutlined} label={`Close ${NAME}`} onClick={onClose} />
      </header>

      {status?.ready && status.sample && (
        <p className="border-b border-line bg-warning-surface px-4 py-2 text-[13px] text-warning">
          Sample shop: these are made-up numbers, and nothing is saved.
        </p>
      )}

      <div className="flex-1 overflow-y-auto overscroll-contain p-4">
        {messages.length === 0 && !listening && (
          <div className="flex min-h-full flex-col items-center justify-center text-center">
            <Orb mood={mood} className="size-20" />
            <p className="mt-5 text-lg/7 font-semibold">How can I help?</p>
            <p className="mt-1 max-w-70 text-fg-secondary">
              Ask about sales, orders and stock, or tell me what to change. I save nothing until you confirm.
            </p>
            <ul className="mt-5 flex flex-wrap justify-center gap-2">
              {IDEAS.map((idea) => (
                <li key={idea}>
                  <Button className="h-9 rounded-full! px-3.5" disabled={off || busy} onClick={() => ask(idea)}>
                    {idea}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ol aria-label="Conversation" aria-live="polite" className="space-y-3">
          {messages.map((m) => (
            <li key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'space-y-3'}>
              <p
                className={`w-fit max-w-[85%] animate-rise rounded-xl px-3.5 py-2.5 text-[15px]/5.5 break-words whitespace-pre-wrap ${
                  m.role === 'user' ? 'rounded-br-sm bg-mint' : 'rounded-bl-sm bg-surface-muted'
                }`}
              >
                <span className="sr-only">{m.role === 'user' ? 'You: ' : `${NAME}: `}</span>
                {m.text}
              </p>
              {m.cards?.length > 0 && <Found cards={m.cards} />}
              {m.action && (
                <ActionCard
                  action={m.action}
                  state={m.state}
                  error={m.error}
                  onConfirm={() => confirm(m)}
                  onCancel={() => change(m.id, { state: 'cancelled', error: '' })}
                />
              )}
            </li>
          ))}
        </ol>
        {listening && (
          <div className="mt-4 flex flex-col items-center text-center">
            <Orb mood="listening" className="size-20" />
            <p className="mt-5 text-lg/7">{heard || 'Go ahead, I am listening.'}</p>
          </div>
        )}
        {(problem || off) && (
          <p role="alert" className="mt-3 rounded-md bg-danger-surface p-3 text-danger">
            {problem ||
              statusError?.message ||
              `${NAME} is not set up yet. Add GEMINI_API_KEY on the server and restart it.`}
          </p>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="border-t border-line p-3">
        <div className="flex items-center gap-2">
          <input
            ref={input}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={500}
            autoComplete="off"
            aria-label={`Ask ${NAME}`}
            placeholder={`Ask ${NAME}…`}
            className="field h-11 rounded-full px-4"
          />
          {text.trim() || !canListen ? (
            <button
              type="submit"
              aria-label="Send"
              title="Send"
              disabled={busy || off || !text.trim()}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-action text-on-action transition hover:bg-action-pressed active:scale-90 disabled:opacity-50"
            >
              <ArrowUpOutlined className="size-5" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              aria-label={listening ? 'Done speaking' : 'Speak'}
              title={listening ? 'Done speaking' : 'Speak'}
              aria-pressed={listening}
              disabled={busy || off}
              onClick={microphone}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-action text-on-action transition hover:bg-action-pressed active:scale-90 disabled:opacity-50"
            >
              <AudioOutlined className="size-5" aria-hidden />
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-xs text-fg-tertiary">Questions go to Google Gemini. {NAME} can make mistakes.</p>
      </form>
    </section>
  )
}

/** The button in the top bar, and the panel it opens. The conversation lasts until the page is reloaded. */
export default function Assistant() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const button = useRef(null)
  const close = useCallback(() => {
    setOpen(false)
    button.current.focus()
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (open) close()
      else if (!document.querySelector('dialog[open]')) setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label={`Ask ${NAME}`}
        aria-keyshortcuts="Meta+K Control+K"
        title={`Ask ${NAME} (${SHORTCUT})`}
        onClick={() => (open ? close() : setOpen(true))}
        className="flex h-10 shrink-0 items-center gap-2 rounded-full px-1.5 font-medium transition hover:bg-surface-muted active:scale-95 sm:pr-3.5"
      >
        <Orb className="size-7" />
        <span className="hidden sm:inline">{NAME}</span>
      </button>
      {open && <Panel messages={messages} setMessages={setMessages} onClose={close} />}
    </>
  )
}
