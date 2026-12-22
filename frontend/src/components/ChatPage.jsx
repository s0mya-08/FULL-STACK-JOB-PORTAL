import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { useSelector, useDispatch } from 'react-redux'
import { Navigate } from 'react-router-dom'
import { io } from 'socket.io-client'
import { ArrowLeft, MessageCircle, Send } from 'lucide-react'
import { USER_API_END_POINT } from '@/utils/constant'
import { setUser } from '@/redux/authSlice'
import Navbar from './shared/Navbar'

const origin = new URL(USER_API_END_POINT).origin
const api = axios.create({ baseURL: origin + '/api/v1', withCredentials: true, timeout: 12000 })

// A response, socket event and reconnect can all contain the same saved message.
function mergeMessages(previous = [], incoming) {
  const byId = new Map(previous.map(m => [m._id, m]))
  for (const m of incoming) byId.set(m._id, m)
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

function mergeChats(previous, incoming) {
  const byId = new Map(previous.map(c => [c._id, c]))
  for (const chat of incoming) {
    if (!byId.has(chat._id) || byId.get(chat._id).lastUpdated <= chat.lastUpdated) byId.set(chat._id, chat)
  }
  return [...byId.values()].sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated))
}

export default function ChatPage() {
  const user = useSelector(store => store.auth.user)
  return user ? <Inbox key={user._id} user={user} /> : <Navigate to="/login" replace />
}

function Inbox({ user }) {
  const dispatch = useDispatch()
  const [chats, setChats] = useState([])
  const [selected, select] = useState(null)
  const [history, setHistory] = useState({})
  const [drafts, setDrafts] = useState({})
  const [sending, setSending] = useState(false)
  const [term, setTerm] = useState('')
  const [results, setResults] = useState([])
  const [error, setError] = useState('')
  const [connection, setConnection] = useState('Connecting…')
  const [refresh, setRefresh] = useState(0)
  const bottom = useRef(null)
  const chat = chats.find(c => c._id === selected)
  const messages = history[selected]
  const other = c => c?.participants.find(p => p._id !== user._id)
  const draft = drafts[selected]

  function receive({ chatId, message, chat }) {
    if (chat) setChats(prev => mergeChats(prev, [chat]))
    setHistory(prev => ({ ...prev, [chatId]: mergeMessages(prev[chatId], [message]) }))
  }

  function report(err) {
    if (axios.isCancel(err)) return
    if (err.response?.status === 401) dispatch(setUser(null))
    else setError(err.response?.data?.message || 'Could not reach chat. Check your connection and try again.')
  }

  useEffect(() => {
    const socket = io(origin, { withCredentials: true, autoConnect: false })
    const offline = () => setConnection('Reconnecting…')
    socket.on('receive_message', receive)
    socket.on('connect', () => {
      setConnection('Connected')
      setRefresh(n => n + 1)
    })
    socket.on('connect_error', offline)
    socket.on('disconnect', offline)
    socket.connect()
    const timer = setInterval(() => {
      if (!socket.connected) setRefresh(n => n + 1)
    }, 12000)
    return () => { clearInterval(timer); socket.removeAllListeners(); socket.disconnect() }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    api.get('/chat', { signal: controller.signal })
      .then(({ data }) => setChats(prev => mergeChats(prev, data.chats))).catch(report)
    return () => controller.abort()
  }, [refresh])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    api.get('/chat/' + selected, { signal: controller.signal }).then(({ data }) => {
      setHistory(prev => ({ ...prev, [selected]: mergeMessages(prev[selected], data.chat.messages) }))
    }).catch(report)
    return () => controller.abort()
  }, [selected, refresh])

  useEffect(() => {
    setResults([])
    if (!term.trim()) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api.get('/user/search', { params: { q: term.trim() }, signal: controller.signal })
        .then(({ data }) => setResults(data.users)).catch(report)
    }, 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [term])

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }) }, [selected, messages?.length])

  async function start(otherUserId) {
    setError('')
    try {
      const { data } = await api.post('/chat', { otherUserId })
      const conversation = data.chat
      setChats(prev => mergeChats(prev, [conversation]))
      setHistory(prev => ({ ...prev, [conversation._id]: mergeMessages(prev[conversation._id], conversation.messages) }))
      select(conversation._id)
      setTerm('')
    } catch (err) { report(err) }
  }

  async function send(event) {
    event.preventDefault()
    if (!selected || !draft?.text.trim() || sending) return
    setSending(true)
    setError('')
    try {
      const { data } = await api.post('/chat/message', {
        chatId: selected, content: draft.text, requestId: draft.id
      })
      receive({ ...data, chatId: selected })
      setDrafts(prev => prev[selected] === draft ? { ...prev, [selected]: undefined } : prev)
    } catch (err) { report(err) }
    finally { setSending(false) }
  }

  return <>
    <Navbar />
    <main className="mx-auto max-w-6xl px-3 py-5">
      {error && <div role="alert" className="mb-3 text-sm text-red-700">{error}
        <button className="ml-2 underline" onClick={() => { setError(''); setRefresh(n => n + 1) }}>Refresh</button>
      </div>}
      <div className="flex h-[78vh] overflow-hidden rounded-xl border bg-white shadow-sm">
        <aside className={`w-full overflow-y-auto p-4 md:block md:w-80 md:border-r ${selected ? 'hidden' : ''}`}>
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-xl font-bold">Chats</h1>
            <span className="text-xs text-gray-500">{connection}</span>
          </div>
          <input type="search" aria-label="Search users" maxLength={100} placeholder="Search users by name or email"
            value={term} onChange={e => setTerm(e.target.value)} className="mb-3 w-full rounded-lg border p-2 text-sm" />
          {term.trim() ? <>
            {!results.length && <p className="text-sm text-gray-500">No matching users</p>}
            {results.map(person => <button key={person._id} onClick={() => start(person._id)}
              className="block w-full rounded-lg p-3 text-left hover:bg-purple-50">
              <span className="font-semibold">{person.fullname}</span>
              <span className="block truncate text-xs text-gray-500">{person.email}</span>
            </button>)}
          </> : <>
            {!chats.length && <p className="text-sm text-gray-500">Search for someone to start your first conversation.</p>}
            {chats.map(c => <button key={c._id} onClick={() => { select(c._id); setError('') }}
              className={`flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-gray-50 ${selected === c._id ? 'bg-purple-50' : ''}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-100 font-semibold text-purple-800">
                {other(c)?.profile?.profilePhoto ? <img src={other(c).profile.profilePhoto} alt="" className="h-full w-full object-cover" /> : other(c)?.fullname?.[0]}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{other(c)?.fullname || 'Former user'}</span>
                <span className="block truncate text-sm text-gray-500">{c.messages.at(-1)?.content || 'Start a conversation'}</span>
              </span>
            </button>)}
          </>}
        </aside>
        {!chat ? <div className="hidden flex-1 flex-col items-center justify-center gap-3 text-gray-500 md:flex">
          <MessageCircle className="text-purple-700" size={36} />Select a conversation
        </div> : <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 border-b p-4">
            <button className="md:hidden" aria-label="Back to chats" onClick={() => select(null)}><ArrowLeft /></button>
            <h2 className="font-semibold">{other(chat)?.fullname || 'Former user'}</h2>
            <span className="text-sm capitalize text-gray-500">{other(chat)?.role}</span>
          </header>
          <div role="log" aria-label="Conversation" className="flex-1 overflow-y-auto p-4">
            {!messages?.length && <p className="text-center text-sm text-gray-500">{messages ? 'Send a message to start the conversation.' : 'Loading…'}</p>}
            {messages?.map(m => {
              const mine = m.sender === user._id
              return <div key={m._id} className={`mb-3 flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <p className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 [overflow-wrap:anywhere] ${mine ? 'bg-[#6A38C2] text-white' : 'bg-gray-100'}`}>{m.content}</p>
                <time className="mt-1 text-xs text-gray-500">{new Date(m.createdAt).toLocaleString()}</time>
              </div>
            })}
            <div ref={bottom} />
          </div>
          <form className="flex gap-2 border-t p-3" onSubmit={send}>
            <input aria-label="Message" maxLength={2000} placeholder="Type a message" value={draft?.text || ''}
              onChange={e => setDrafts({ ...drafts, [selected]: { text: e.target.value, id: crypto.randomUUID() } })}
              className="min-w-0 flex-1 rounded-lg border px-3 py-2" />
            <button type="submit" disabled={!draft?.text.trim() || sending} className="flex items-center gap-2 rounded-lg bg-[#6A38C2] px-4 text-white disabled:opacity-50">
              <Send size={16} />Send
            </button>
          </form>
        </section>}
      </div>
    </main>
  </>
}
