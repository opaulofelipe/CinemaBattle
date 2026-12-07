
import { firebaseConfig } from "./firebase-config.js";
const game = window.CinemaBattle;
const $ = id => document.getElementById(id);
const ui = Object.fromEntries(["Setup","Name","Code","Create","Join","Room","RoomCode","Copy","Leave","Round","Players","Next","Message","Connection"].map(k => [k,$("online"+k)]));
const options=$("onlineOptions"), roomTools=$("roomTools"), onlineHeading=document.querySelector(".onlineHeading");
const STORAGE = "cinemabattle-online-room-v1";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
const message = text => { ui.Message.textContent = text; };
let api, db, uid, initPromise, roomCode="", room=null, unsubscribe=null, busy=false, live=false, lastView="";
const saved = () => { try { return JSON.parse(localStorage.getItem(STORAGE)||"null"); } catch { return null; } };
function store(code) { try { if(code) localStorage.setItem(STORAGE,JSON.stringify({code,uid})); else localStorage.removeItem(STORAGE); } catch {} }
function codeFrom(value) { return value.trim().toUpperCase(); }
function validCode(code) { return /^[A-HJ-NP-Z2-9]{8}$/.test(code); }
function randomCode() { return Array.from(crypto.getRandomValues(new Uint8Array(8)), n=>ALPHABET[n%ALPHABET.length]).join(""); }
function player(name) { return {name,round:0,errors:0,score:0,status:"ready",guess:""}; }
function progress(p, round) { return p.round===round ? p : {...p,round,errors:0,status:"playing",guess:""}; }
// Shared turn state is derived from fields already authorized by Firestore.
function roundState(r) {
  const ids=Object.keys(r.players).sort((a,b)=>a===r.host?-1:b===r.host?1:a.localeCompare(b));
  const offset=(Math.max(1,r.round)-1)%Math.max(1,ids.length);
  const order=ids.slice(offset).concat(ids.slice(0,offset));
  const entries=order.map(id=>({id,...progress(r.players[id],r.round)}));
  const errors=entries.reduce((n,p)=>n+p.errors,0);
  const winner=entries.find(p=>p.status==="won");
  const total=errors+entries.filter(p=>p.status==="won").length;
  const finished=Boolean(winner)||errors>=5;
  const turn=r.round&&!finished&&order.length>=2?order[total%order.length]:null;
  const previous=winner || (total?entries[(total-1)%entries.length]:null);
  const last=previous?.guess?previous:null;
  const revision=JSON.stringify([r.round,order,entries.map(p=>[p.id,p.errors,p.status,p.guess])]);
  return {order,entries,errors,winner,total,finished,turn,last,revision};
}
const turnNotice=document.createElement("div");
turnNotice.className="statusLine";turnNotice.id="onlineTurnNotice";
turnNotice.setAttribute("role","status");turnNotice.setAttribute("aria-live","polite");
turnNotice.hidden=true;
$("gameHints").querySelector(".hints").before(turnNotice);
const displayGuess=g=>game.titleFor?.(g)||g;
function ref(code=roomCode) { return api.doc(db,"cinemaRooms",code); }
function showError(error) {
  console.error(error);
  const friendly={
    "auth/operation-not-allowed":"Ative o provedor Anônimo em Firebase Authentication.",
    "auth/unauthorized-domain":"Autorize o domínio do GitHub Pages no Authentication.",
    "auth/invalid-api-key":"Confira a chave em firebase-config.js.",
    "permission-denied":"Acesso negado. Confira as regras do Firestore e se a sala ainda existe.",
    "unavailable":"Sem conexão com o Firebase. Tente novamente."
  };
  message(friendly[error.code] || error.message || String(error));
}
async function connect() {
  if(!configured) throw Error("Configure firebase-config.js para habilitar as salas.");
  if(!initPromise) initPromise=(async()=>{
    await game.ready();
    const base="https://www.gstatic.com/firebasejs/13.4.0/";
    const [app,auth,firestore]=await Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js"),import(base+"firebase-firestore.js")]);
    api=firestore;
    const instance=app.initializeApp(firebaseConfig);
    const a=auth.getAuth(instance);
    await a.authStateReady();
    if(!a.currentUser) await auth.signInAnonymously(a);
    uid=a.currentUser.uid;
    db=firestore.getFirestore(instance);
  })().catch(err=>{initPromise=null;throw err});
  return initPromise;
}
function syncControls() {
  ui.Create.disabled=busy||!configured;
  ui.Join.disabled=busy||!configured;
  ui.Leave.disabled=busy;
  ui.Copy.disabled=!roomCode;
  const state=room&&room.round?roundState(room):null;
  ui.Next.hidden=!(room && room.host===uid)||Boolean(state&&!state.finished);
  ui.Next.disabled=busy||!live||!room||Object.keys(room.players).length<2||Boolean(state&&!state.finished);
  if(roomCode) game.lock(busy||!live||!navigator.onLine||!state||state.finished||state.turn!==uid);
  ui.Connection.textContent=roomCode ? (live&&navigator.onLine?"Conectado":"Reconectando…") : "Modo individual";
}
async function action(fn) {
  if(busy) return;
  busy=true; syncControls();
  try { await fn(); } catch(err) { showError(err); }
  finally { busy=false; syncControls(); }
}
function clearRoom(text) {
  if(unsubscribe) unsubscribe();
  unsubscribe=null; roomCode=""; room=null; live=false; lastView="";
  store(""); ui.Setup.hidden=false; ui.Room.hidden=true;
  options.hidden=false; options.open=false; onlineHeading.hidden=true; roomTools.open=true;
  turnNotice.hidden=true; turnNotice.textContent=""; game.exit(); message(text||""); syncControls();
}
function attach(code) {
  if(unsubscribe) unsubscribe();
  roomCode=code; room=null; lastView=""; live=false; store(code);
  ui.Code.value=code; ui.Setup.hidden=true; ui.Room.hidden=false;
  options.hidden=true; onlineHeading.hidden=false; roomTools.open=true;
  ui.RoomCode.textContent="Sala "+code;
  game.enter(submitGuess); message("Conectando à sala…"); syncControls();
  unsubscribe=api.onSnapshot(ref(code),{includeMetadataChanges:true},snap=>{
    if(roomCode!==code) return;
    live=!snap.metadata.fromCache;
    if(!snap.exists()) { if(live) clearRoom("A sala foi encerrada ou não existe mais."); else syncControls(); return; }
    const r=snap.data();
    if(!r.players[uid]) { if(live) clearRoom("Você não pertence mais à sala."); return; }
    const firstRound=r.round>0&&(!room||!room.round);
    room=r; if(firstRound) roomTools.open=false; renderRoom(); syncControls();
  },err=>{live=false;syncControls();showError(err)});
}
function renderRoom() {
  const r=room, state=roundState(r);
  const players=state.order.map(id=>[id,r.players[id]]);
  ui.Round.textContent=r.round ? "Rodada "+r.round : players.length+"/6 jogadores";
  ui.Players.replaceChildren();
  for(const [id,p] of players) {
    const row=document.createElement("div");row.className="onlinePlayer";
    if(r.round&&id===state.turn) row.classList.add("isTurn");
    const name=document.createElement("span");name.textContent=p.name+(id===uid?" (você)":"");if(id===r.host) name.title="Anfitrião";
    const info=document.createElement("small");
    const current=progress(p,r.round);
    info.className="playerScore";info.textContent=p.score+" pts";
    row.append(name,info);
    if(r.round&&current.guess) {
      const detail=document.createElement("small");
      detail.className="playerGuess";
      detail.textContent=(current.status==="won"?"✓ ":"✗ ")+displayGuess(current.guess);
      detail.setAttribute("aria-label","Último chute: "+displayGuess(current.guess)+(current.status==="won"?", acertou":", errou"));
      row.append(detail);
    }
    ui.Players.append(row);
  }
  ui.Next.textContent=r.round?"Próximo filme":"Iniciar partida";
  if(!r.round) { turnNotice.hidden=true; game.lobby(); message(players.length<2?"Aguardando jogadores…":r.host===uid?"":"Aguardando início…");return; }
  const status=state.finished?(state.winner?.id===uid?"won":"lost"):"playing";
  const key=[r.round,state.total,status].join(":");
  if(key!==lastView) {
    lastView=key;game.render(r.film,state.errors,status,false);
  }
  const turnName=state.turn?r.players[state.turn].name:"";
  const main=!live?"Reconectando…":state.finished?(state.winner?state.winner.name+" acertou!":"Fim da rodada"):!state.turn?"Aguardando jogador":state.turn===uid?"Sua vez":"Vez de "+turnName;
  turnNotice.hidden=false;turnNotice.textContent=main;
  turnNotice.classList.toggle("isMine",live&&!state.finished&&state.turn===uid);
  turnNotice.classList.toggle("isFinished",state.finished);
  message("");
}
function getName() {
  const name=ui.Name.value.trim();
  if(!name||name.length>24) throw Error("Digite um apelido de até 24 caracteres.");
  return name;
}
ui.Create.addEventListener("click",()=>action(async()=>{
  const name=getName();await connect();
  for(let i=0;i<5;i++) {
    const code=randomCode(), target=ref(code);
    const created=await api.runTransaction(db,async tx=>{
      const snap=await tx.get(target);if(snap.exists()) return false;
      tx.set(target,{host:uid,round:0,film:null,players:{[uid]:player(name)}});return true;
    });
    if(created) { attach(code);return; }
  }
  throw Error("Não foi possível gerar código. Tente novamente.");
}));
ui.Join.addEventListener("click",()=>action(async()=>{
  const code=codeFrom(ui.Code.value);
  if(!validCode(code)) throw Error("Digite o código de oito caracteres do convite.");
  const name=getName();await connect();
  await api.runTransaction(db,async tx=>{
    const target=ref(code),snap=await tx.get(target);
    if(!snap.exists()) throw Error("Sala não encontrada.");
    const r=snap.data();
    if(r.players[uid]) return;
    if(r.round!==0) throw Error("A partida já começou. Entre antes da primeira rodada.");
    if(Object.keys(r.players).length>=6) throw Error("Sala cheia (6 jogadores).");
    tx.update(target,{players:{...r.players,[uid]:player(name)}});
  });
  attach(code);
}));
ui.Next.addEventListener("click",()=>action(async()=>{
  if(!room||room.host!==uid||!live) return;
  const expected=room.round;
  if(expected && !roundState(room).finished) return;
  const movie=game.draw(room.film?._nTitle);
  await api.runTransaction(db,async tx=>{
    const target=ref(),snap=await tx.get(target);
    if(!snap.exists()) throw Error("Sala encerrada.");
    const r=snap.data();
    if(r.host!==uid||r.round!==expected||Object.keys(r.players).length<2||(expected&&!roundState(r).finished)) throw Error("A sala mudou. Tente novamente.");
    tx.update(target,{round:expected+1,film:movie});
  });
}));
function submitGuess(title) {
  return action(async()=>{
    if(!live||!room||!room.round) return;
    const expected=room.round, guess=game.normalize(title);
    const old=roundState(room);
    if(old.finished||old.turn!==uid) throw Error("Aguarde sua vez.");
    await api.runTransaction(db,async tx=>{
      const target=ref(),snap=await tx.get(target);
      if(!snap.exists()) throw Error("Sala encerrada.");
      const r=snap.data();
      if(r.round!==expected||!r.players[uid]) throw Error("A rodada mudou.");
      const p=progress(r.players[uid],expected);
      const current=roundState(r);
      if(current.revision!==old.revision||current.finished||current.turn!==uid||p.status!=="playing") throw Error("A vez mudou. Aguarde a atualização da sala.");
      const correct=guess===r.film._nTitle;
      const errors=p.errors+(correct?0:1);
      const updated={...p,guess,errors,status:correct?"won":errors>=5?"lost":"playing",score:p.score+(correct?5-p.errors:0)};
      tx.update(target,{players:{...r.players,[uid]:updated}});
    });
  });
}
ui.Leave.addEventListener("click",()=>action(async()=>{
  if(!roomCode) return;
  if(!live||!room) { if(confirm("Sair neste dispositivo? Sua vaga permanecerá na sala até o anfitrião encerrá-la.")) clearRoom("Você saiu localmente."); return; }
  const host=room.host===uid;
  if(!confirm(host?"Encerrar a sala para todos os jogadores?":"Sair da sala? Você perderá sua vaga e pontuação.")) return;
  const target=ref();
  await api.runTransaction(db,async tx=>{
    const snap=await tx.get(target);
    if(!snap.exists()) return;
    const r=snap.data();
    if(r.host===uid) tx.delete(target);
    else if(r.players[uid]) { const players={...r.players};delete players[uid];tx.update(target,{players}); }
  });
  if(roomCode) clearRoom(host?"Sala encerrada.":"Você saiu da sala.");
}));
ui.Copy.addEventListener("click",async()=>{
  const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("sala",roomCode);
  try { await navigator.clipboard.writeText(url.href);message("Convite copiado."); }
  catch { message("Código do convite: "+roomCode); }
});
window.addEventListener("online",syncControls);
window.addEventListener("offline",syncControls);
const invitation=codeFrom(new URL(location.href).searchParams.get("sala")||"");
if(validCode(invitation)) { ui.Code.value=invitation; options.open=true; }
if(!configured) message("Modo online ainda não configurado. O jogo individual continua disponível.");
else {
  message("");
  const previous=saved();
  if(previous&&validCode(previous.code)&&(!invitation||invitation===previous.code)) action(async()=>{
    await connect();
    if(previous.uid!==uid) { store("");return; }
    attach(previous.code);
  });
}
syncControls();
