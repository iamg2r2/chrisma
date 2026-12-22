import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [page, setPage] = useState("home");
  const [dare, setDare] = useState("");
  const [sent, setSent] = useState(false);
  const [installed, setInstalled] = useState(false);
  async function enableNotifications() {
    if (!("Notification" in window)) return alert("Notifications are not supported in this browser.");
    const permission = await Notification.requestPermission();
    alert(permission === "granted" ? "Notifications are enabled on this device. Remote push still needs server setup." : "Notification permission was not granted.");
  }
  function submitDare(e) { e.preventDefault(); if (dare.trim().length < 5) return; setSent(true); setDare(""); }
  React.useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(console.error); }, []);
  return <main className="shell">
    <header><div className="brand"><span className="brand-mark">✳</span><span>chrisma</span></div><span className="season">THE CHRISTMAS DARE CLUB</span></header>
    <section className="hero">
      <div className="sparkle s1">✦</div><div className="sparkle s2">✳</div>
      <div className="eyebrow">A LITTLE MISCHIEF. A LOT OF JOY.</div>
      <h1>Make this<br/><em>Christmas</em><br/>unforgettable.</h1>
      <p>Kind dares, secret surprises, and tiny moments that bring us closer.</p>
      <div className="mascot" aria-label="Friendly star character"><span>✦</span><i>••</i><b>⌣</b></div>
      <button className="primary" onClick={() => setPage("send")}>Send a little dare <span>↗</span></button>
    </section>
    <nav><button className={page==="home"?"active":""} onClick={()=>setPage("home")}>Home</button><button className={page==="send"?"active":""} onClick={()=>setPage("send")}>Send a dare</button><button className={page==="inbox"?"active":""} onClick={()=>setPage("inbox")}>My surprises</button></nav>
    {page==="send" && <section className="panel"><div className="eyebrow">PASS THE JOY ALONG</div><h2>Send a secret dare</h2><p>Write a fun, kind challenge for your chosen Christmas person.</p><form onSubmit={submitDare}><label>Your dare</label><textarea value={dare} onChange={e=>setDare(e.target.value)} placeholder="Challenge them to sing their favourite Christmas song..." maxLength={240}/><small>{dare.length}/240 characters</small><button className="primary" type="submit">Send anonymously ↗</button></form>{sent && <p className="success">Your demo dare is ready! Live anonymous delivery is not connected yet.</p>}</section>}
    {page==="inbox" && <section className="panel"><div className="eyebrow">A SURPRISE IS WAITING</div><h2>Your little surprises</h2><div className="empty">✧<p>Your inbox will light up when a dare arrives.</p></div></section>}
    {page==="home" && <section className="tiles"><article><span>01 / THE GAME</span><h3>Pick your person.</h3><p>One name. One secret connection.</p></article><article><span>02 / THE FUN</span><h3>Send a dare.</h3><p>Make someone smile, laugh, or try something new.</p></article></section>}
    <section className="utility"><button onClick={enableNotifications}>♧ Turn on notifications</button><button onClick={()=>setInstalled(true)}>＋ Add to home screen</button></section>
    {installed && <p className="hint">On your browser menu, choose “Add to Home screen” or “Install app”.</p>}
    <footer>Made for merry little moments <span>✳</span></footer>
  </main>;
}
createRoot(document.getElementById("root")).render(<App />);
