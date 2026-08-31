import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useSelector } from 'react-redux';
import { USER_API_END_POINT } from '@/utils/constant';
import { io } from 'socket.io-client';

const API_BASE = USER_API_END_POINT.replace('/api/v1/user', ''); // e.g. http://localhost:8000

const ChatPage = () => {
  const { user } = useSelector((store) => store.auth);
  const [chats, setChats] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const socketRef = useRef(null);
  const selectedChatRef = useRef(null);

  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  useEffect(() => {
    socketRef.current = io(API_BASE, { withCredentials: true });
    socketRef.current.on('connect', () => {
      console.log('Connected to socket:', socketRef.current.id);
    });

    socketRef.current.on('receive_message', (data) => {
      if (data?.chatId === selectedChatRef.current?._id) {
        setMessages((prev) => [...prev, data.message]);
      }
      fetchChats();
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  // search users in DB and show results so user can start chat with them
  const searchUsers = async (term) => {
    try {
      if (!term || !term.trim()) {
        setSearchResults([]);
        return;
      }
      const res = await axios.get(`${API_BASE}/api/v1/user/search?q=${encodeURIComponent(term)}`, { withCredentials: true });
      if (res.data.success) setSearchResults(res.data.users || []);
    } catch (err) {
      console.error('Search error', err);
    }
  };

  const startChatWithUser = async (otherUser) => {
    try {
      const res = await axios.post(`${API_BASE}/api/v1/chat`, { otherUserId: otherUser._id }, { withCredentials: true });
      if (res.data.success) {
        const chat = res.data.chat;
        setSelectedChat(chat);
        setMessages(chat.messages || []);
        // join room via socket if connected
        if (socketRef.current) socketRef.current.emit('join', { room: chat._id });
        // refresh chats list
        fetchChats();
        // clear search
        setSearchTerm('');
        setSearchResults([]);
      }
    } catch (err) {
      console.error('start chat error', err);
    }
  };


  useEffect(() => {
    fetchChats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchChats = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/v1/chat`, { withCredentials: true });
      if (res.data.success) setChats(res.data.chats);
    } catch (err) {
      console.error(err);
    }
  };

  const openChat = async (chat) => {
    try {
      setSelectedChat(chat);
      const res = await axios.get(`${API_BASE}/api/v1/chat/${chat._id}`, { withCredentials: true });
      if (res.data.success) {
        setMessages(res.data.chat.messages || []);
      }

      // join room
      socketRef.current?.emit('join', { room: chat._id });
    } catch (err) {
      console.error(err);
    }
  };

  const sendMessage = () => {
    if (!text || !selectedChat) return;
    const payload = { chatId: selectedChat._id, sender: user?._id, content: text };
    socketRef.current?.emit('send_message', payload);

    // optimistic update
    setMessages((prev) => [...prev, { sender: user?._id, content: text, createdAt: new Date() }]);
    setText('');
  };

  return (
    <div className="max-w-7xl mx-auto mt-5">
      <div className="flex gap-4 h-[80vh]">
        <div className="w-1/4 bg-white border rounded p-3 overflow-y-auto">
          <h3 className="font-semibold mb-3">Chats</h3>

          <div className="mb-3">
            <input
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); searchUsers(e.target.value); }}
              className="w-full border rounded p-2"
              placeholder="Search users by name or email"
            />
            {searchResults.length > 0 && (
              <div className="mt-2 bg-white border rounded max-h-48 overflow-y-auto">
                {searchResults.map((u) => (
                  <div key={u._id} className="p-2 hover:bg-gray-50 cursor-pointer flex items-center gap-2" onClick={() => startChatWithUser(u)}>
                    <img src={u.profile?.profilePhoto} alt={u.fullname} className="h-8 w-8 rounded-full object-cover" />
                    <div>
                      <div className="font-medium">{u.fullname}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {chats.length === 0 && searchResults.length === 0 ? (
            <div className="text-sm text-muted-foreground">No chats yet. Use the search above to start a conversation.</div>
          ) : (
            chats.map((c) => {
              const other = c.participants.find((p) => p._id !== user?._id);
              return (
                <div key={c._id} onClick={() => openChat(c)} className="p-2 cursor-pointer hover:bg-gray-50 rounded">
                  <div className="font-medium">{other?.fullname || 'Unknown'}</div>
                  <div className="text-sm text-muted-foreground">{c.messages?.[c.messages.length - 1]?.content}</div>
                </div>
              );
            })
          )}
        </div>
        <div className="flex-1 bg-white border rounded flex flex-col">
          <div className="p-3 border-b">
            <h3 className="font-semibold">{selectedChat ? (selectedChat.participants.find(p => p._id !== user?._id)?.fullname) : 'Select a chat'}</h3>
          </div>
          <div className="flex-1 p-3 overflow-y-auto">
            {messages.map((m, idx) => (
              <div key={idx} className={`mb-2 ${m.sender === user?._id ? 'text-right' : 'text-left'}`}>
                <div className={`${m.sender === user?._id ? 'inline-block bg-blue-100' : 'inline-block bg-gray-100'} p-2 rounded`}>{m.content}</div>
                <div className="text-xs text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
          <div className="p-3 border-t flex gap-2">
            <input value={text} onChange={(e)=>setText(e.target.value)} className="flex-1 border rounded p-2" placeholder="Type a message" />
            <button onClick={sendMessage} className="bg-[#6A38C2] text-white px-4 py-2 rounded">Send</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
