import { useEffect, useRef, useState } from 'react';
import { http, readError } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Icon from '../Icon.jsx';

const SUGGESTIONS = ['Where is the venue?', 'রেজিস্ট্রেশন কীভাবে করব?', 'When does the first session start?'];
const EMAIL = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/;

/** Makes email addresses in a text clickable. */
const withLinks = (text) =>
  text.split(EMAIL).map((part, index) =>
    index % 2 ? (
      <a key={index} href={`mailto:${part}`}>
        {part}
      </a>
    ) : (
      part
    ),
  );

function Message({ from, text }) {
  if (from === 'fallback') {
    return (
      <div className="msg bot fallback">
        <Icon name="info" className="sm" />
        <span>{withLinks(text)}</span>
      </div>
    );
  }
  return <div className={`msg ${from} whitespace-pre-line wrap-anywhere`}>{from === 'bot' ? withLinks(text) : text}</div>;
}

/** Event help chatbot: a bubble that opens a panel. The page decides if it is open. */
export default function ChatWidget({ event, open, onOpenChange }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(null); // the question that could not be answered
  const log = useRef(null);
  const input = useRef(null);
  const bubble = useRef(null);

  const close = () => {
    onOpenChange(false);
    // the bubble is back after this render
    setTimeout(() => bubble.current?.focus());
  };

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, busy, failed, open]);

  const add = (from, content) => setMessages((list) => [...list, { from, text: content }]);

  const send = async (question) => {
    setBusy(true);
    setFailed(null);
    try {
      const { data } = await http.post(`/events/${event.id}/chat`, { message: question });
      add(data.answered ? 'bot' : 'fallback', data.reply);
    } catch (error) {
      const { code, message } = readError(error);
      if (code === 'TOO_MANY_REQUESTS' || code === 'VALIDATION_ERROR') add('fallback', message);
      else setFailed(question);
    } finally {
      setBusy(false);
    }
  };

  const ask = (question) => {
    if (!question || busy) return;
    add('me', question);
    setText('');
    send(question);
    input.current?.focus();
  };

  if (!open) {
    return (
      <button type="button" className="chat-fab" ref={bubble} onClick={() => onOpenChange(true)} aria-label="Open event assistant">
        <Icon name="chat" className="lg" />
        {!failed && <span className="dot" />}
      </button>
    );
  }

  return (
    <section className="chat-panel" role="dialog" aria-label="Event assistant" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="chat-head">
        <span className="bot-av">
          <Icon name="bot" />
        </span>
        <div className="ch-title min-w-0">
          <b>Event Assistant</b>
          <span>
            <i className={`online ${failed ? 'off' : ''}`} />
            <span className="truncate">{failed ? 'Unavailable right now' : event.title}</span>
          </span>
        </div>
        <button type="button" className="x-btn light" onClick={close} aria-label="Close">
          <Icon name="x" />
        </button>
      </div>

      <div className="chat-log" ref={log} aria-live="polite">
        <div className="msg bot">
          Hi{user ? ` ${user.name.split(' ')[0]}` : ''}! I can answer questions about <b>{event.title}</b>: schedule, venue and registration. You can
          ask in English or বাংলা.
        </div>
        <div className="chips">
          {SUGGESTIONS.map((question) => (
            <button key={question} type="button" disabled={busy} onClick={() => ask(question)}>
              {question}
            </button>
          ))}
        </div>
        {messages.map((message, index) => (
          <Message key={index} {...message} />
        ))}
        {busy && (
          <div className="msg bot typing" role="status" aria-label="The assistant is typing">
            <span />
            <span />
            <span />
          </div>
        )}
        {failed && (
          <div className="alert alert-warn chat-alert" role="alert">
            <Icon name="alert" />
            <div>
              <b>The assistant is not available right now</b>
              Everything else on the site works as usual. For urgent questions, email{' '}
              <a href={`mailto:${event.contact_email}`}>{event.contact_email}</a>.
              <div className="mt-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => send(failed)}>
                  <Icon name="refresh" className="sm" />
                  Try again
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text.trim());
        }}
      >
        <input
          className="input"
          ref={input}
          aria-label="Your question"
          placeholder="Ask in English or বাংলা…"
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn btn-primary send" type="submit" aria-label="Send" disabled={busy || !text.trim()}>
          <Icon name="send" className="sm" />
        </button>
      </form>
      <p className="chat-note">Answers come from this event's information. The assistant can't register you or change your booking.</p>
    </section>
  );
}
