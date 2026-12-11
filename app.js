(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const KEY = "roomiz-demo-v1";
  let state; try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }
  state.requests ||= []; state.interests ||= [];
  // Outside candidates start from the fictional samples in data.js.
  const outsideSamples = () => JSON.parse(JSON.stringify(window.ROOMIZ_OUTSIDE_SAMPLES || []));
  if (!Array.isArray(state.outside)) state.outside = outsideSamples();
  // The Found elsewhere tab shows by default; it can be hidden from Demo admin.
  if (typeof state.showInternal !== "boolean") state.showInternal = true;
  // Connection flow: students' "I'm interested" clicks, the matches made when an
  // outside candidate joins, and the notifications both create (all demo only).
  const interestSamples = () => JSON.parse(JSON.stringify(window.ROOMIZ_OUTSIDE_INTEREST_SAMPLES || []));
  if (!Array.isArray(state.outsideInterest)) state.outsideInterest = interestSamples();
  state.connections ||= [];
  state.notifications ||= [];
  state.signups ||= [];
  let pendingPackage = "";
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const toast = (message) => { const el = $("#toast"); el.textContent=message; el.classList.add("visible"); clearTimeout(window.roomizToastTimer); window.roomizToastTimer=setTimeout(()=>el.classList.remove("visible"),3500); };
  // Real backend (backend.js + config.js). When config.js is empty this is
  // off and the site behaves exactly like the browser-only demo.
  const backend = window.RoomizBackend || { enabled: false };
  function sendToBackend(call) {
    if (!backend.enabled) return Promise.resolve(false);
    return call().then(() => true).catch(err => {
      console.warn("Roomiz backend:", err);
      toast("Saved on this device, but the Roomiz server couldn't be reached.");
      return false;
    });
  }
  const icon = (name) => '<svg class="icon"><use href="#i-'+name+'"></use></svg>';
  const safe = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const tabs = $$(".demo-tab");
  function show(view) {
    tabs.forEach(b => {const active = b.dataset.view===view; b.classList.toggle("active", active);b.setAttribute("aria-selected",String(active));});
    $$(".demo-panel").forEach(p=>p.classList.toggle("hidden",p.id!=="panel-"+view));
    if(view==="admin") renderAdmin();
    if(view==="matches") renderMatches();
    if(view==="movein") renderMoveIn();
    if(view==="outside") renderOutside();
  }
  tabs.forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
  $("#go-profile")?.addEventListener("click",()=>show("profile"));
  // Original matches-tab content, restored by Reset so no stale cards remain.
  const matchesEmptyHtml = $("#matches-area").innerHTML;
  const matchesEmptySubtitle = $("#matches-subtitle").textContent;
  $("#profile-form").addEventListener("change",e=>{
    if(e.target.name==="housing") $("#budget-field").classList.toggle("hidden",e.target.value!=="apartment");
    if(e.target.name==="priority" && $$('input[name="priority"]:checked').length>3) {e.target.checked=false;$("#form-note").textContent="Choose up to three priorities."; } else {$("#form-note").textContent="";}
  });
  $("#budget-field").classList.add("hidden");
  /* ---------- Shared matching (Roomiz users and outside candidates) ---------- */
  const MATCH_WEIGHTS={sleep:3,clean:3,noise:3,study:2,guests:2};
  const FACTOR_LABELS={sleep:"bedtime",clean:"cleanliness",noise:"noise",study:"study style",guests:"guests"};
  // With fewer known lifestyle factors than this, no score is shown at all.
  const MIN_SCORE_FACTORS=2;
  const known=(v)=>v!==undefined&&v!==null&&v!=="";
  // Scores only the factors we know. Roomiz users always have all five;
  // outside candidates may not, which gives a "limited" or "none" result.
  function compatibility(candidate,profile){
    let score=0,max=0;const missing=[];
    for(const field of Object.keys(MATCH_WEIGHTS)){
      if(!known(candidate[field])){missing.push(field);continue;}
      const w=MATCH_WEIGHTS[field]*(profile.priority.includes(field)?2:1);
      let similarity;
      if(field==="clean"||field==="noise")similarity=Math.max(0,1-Math.abs(Number(profile[field])-Number(candidate[field]))/4);
      else similarity=profile[field]===candidate[field]?1:0.45;
      score+=similarity*w;max+=w;
    }
    const total=Object.keys(MATCH_WEIGHTS).length,factors=total-missing.length;
    if(factors<MIN_SCORE_FACTORS)return {score:null,level:"none",factors,total,missing};
    return {score:Math.round(65+35*(score/max)),level:missing.length?"limited":"full",factors,total,missing};
  }
  // The same housing and budget filter for both lists. Unknown values never exclude anyone.
  function fitIssues(candidate,profile){
    const issues=[];
    if(known(candidate.housing)&&candidate.housing!=="either"&&candidate.housing!==profile.housing)issues.push("Wants a different housing type");
    if(profile.housing==="apartment"&&known(candidate.budget)&&Number(candidate.budget)>Number(profile.budget))issues.push("Budget above the profile's max rent");
    return issues;
  }
  $("#profile-form").addEventListener("submit", e=>{
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const profile=Object.fromEntries([...form.entries()].filter(([k])=>k!=="priority"));
    profile.priority=form.getAll("priority");
    state.profile=profile;save();sendToBackend(()=>backend.saveProfile(profile));renderMatches();show("matches");
    $("#matches-subtitle").textContent="Sample candidates ranked by your selected preferences. All names are fictional.";
    toast("Demo shortlist generated. These are fictional candidates.");
  });
  function renderMatches(){
    const p=state.profile;
    if(!p){
      // No profile (e.g. after Reset): show the normal empty state again.
      $("#matches-area").innerHTML=matchesEmptyHtml;
      $("#matches-subtitle").textContent=matchesEmptySubtitle;
      $("#go-profile").addEventListener("click",()=>show("profile"));
      return;
    }
    const results=(window.ROOMIZ_CANDIDATES||[]).filter(c=>!fitIssues(c,p).length).map(c=>({...c,score:compatibility(c,p).score})).sort((a,b)=>b.score-a.score).slice(0,5);
    const matchedIds=myConnections().map(c=>c.userId);
    $("#matches-area").innerHTML=studentUpdatesHtml()+connectionsHtml()+(results.length ? '<div class="matches-grid">'+results.map(c=>'<article class="candidate-card"><div class="candidate-heading"><span class="avatar">'+safe(c.name[0])+'</span><div><strong>'+safe(c.name)+'</strong><p><span class="roomiz-badge">Roomiz profile</span> Fictional UCR demo candidate</p></div><span class="match-pill">'+c.score+'%*</span></div>'+(matchedIds.includes(c.id)?'<p class="matched-note">'+icon("check")+' Matched: you were interested before they joined</p>':'')+'<p>'+safe(c.bio)+'</p><div class="candidate-facts"><span>Sleep: '+safe(c.sleep)+'</span><span>Cleanliness: '+c.clean+'/5</span><span>Noise: '+c.noise+'/5</span></div><button class="btn btn-outline request-intro" data-id="'+safe(c.id)+'">Request intro '+icon("arrow")+'</button></article>').join("")+'</div><p class="fine-print">*Scores are illustrative comparisons, not scientific probabilities. No real introductions occur.</p>' : '<p>No sample candidates meet these criteria. Adjust your preferences to try again.</p>')+outsideForStudentHtml();
    $$(".interest-btn").forEach(btn=>btn.addEventListener("click",()=>toggleInterest(btn.dataset.id)));
    $("#updates-read")?.addEventListener("click",()=>{myNotifications().forEach(n=>{n.read=true;});save();renderMatches();});
    $$(".request-intro").forEach(btn=>btn.addEventListener("click",()=>{
      const c=(window.ROOMIZ_CANDIDATES||[]).find(x=>x.id===btn.dataset.id);
      if(!c)return;
      if(state.requests.some(x=>x.id===c.id)){toast("Already requested in this demo.");return;}
      state.requests.push({id:c.id,name:c.name,status:"Pending (demo)",when:new Date().toLocaleString()});save();sendToBackend(()=>backend.requestIntro(c.id,c.name));toast("Mock introduction requested for "+c.name+".");
      btn.textContent="Requested (demo)";btn.disabled=true;
    }));
    $$(".request-intro").forEach(btn=>{if(state.requests.some(x=>x.id===btn.dataset.id)){btn.textContent="Requested (demo)";btn.disabled=true;}});
  }
  function renderAdmin(){
    $("#request-count").textContent=state.requests.length;
    $("#interest-count").textContent=state.interests.length;
    const entries=[...state.requests.map((r,i)=>({kind:"Request",label:r.name,status:r.status,index:i})),...state.interests.map(r=>({kind:"Package interest",label:r.name,status:"Recorded (demo)"})),...state.signups.map(s=>({kind:"Early access",label:s.name,status:(s.sent?"Sent to the Roomiz database":"Saved in this browser only")+" · "+s.when}))];
    $("#admin-list").innerHTML=entries.length ? entries.map(e=>'<div class="admin-entry"><div><strong>'+safe(e.kind)+': '+safe(e.label)+'</strong><p>'+safe(e.status)+'</p></div>'+(e.kind==="Request"?'<button class="btn btn-outline status-button" data-index="'+e.index+'">Mark reviewed</button>':"")+'</div>').join("") : '<p class="empty-admin">No demo activity yet. Complete the questionnaire and click Request Intro or preview a package.</p>';
    $$(".status-button").forEach(btn=>btn.addEventListener("click",()=>{state.requests[Number(btn.dataset.index)].status="Reviewed (demo)";save();renderAdmin();}));
    renderAdminMoves();
    renderAdminOutside();
    renderAdminNotifications();
  }
  $$(".package-interest").forEach(btn=>btn.addEventListener("click",()=>{
    pendingPackage=btn.dataset.package;$("#dialog-description").textContent="Preview an interest request for "+pendingPackage+". No purchase or payment will take place.";
    $("#package-dialog").showModal();
  }));
  $("#dialog-close").addEventListener("click",()=>$("#package-dialog").close());
  $("#dialog-cancel").addEventListener("click",()=>$("#package-dialog").close());
  $("#dialog-confirm").addEventListener("click",()=>{
    state.interests.push({name:pendingPackage,when:new Date().toLocaleString()});save();sendToBackend(()=>backend.packageInterest(pendingPackage));$("#package-dialog").close();toast("Mock package interest saved. View it in Demo Admin.");
  });
  $("#reset-demo").addEventListener("click",()=>{if(confirm("Reset sample demo requests, package interest, move-in bookings, checklist and outside candidates on this browser?")){state={requests:[],interests:[],signups:[],moves:[],checklist:{},outside:outsideSamples(),outsideInterest:interestSamples(),connections:[],notifications:[],showInternal:state.showInternal};editingMove=false;editingOutsideId=null;save();renderAdmin();renderMatches();renderMoveIn();renderOutside();toast("Demo data cleared.");}});

  /* =====================================================================
     Move-in concierge (demo)
     Powers the "3. Move-in plan" tab and the Move-in bookings admin view.
     Everything is sample data saved in this browser (state.moves and
     state.checklist). No real booking, payment, crew dispatch or
     messages ever happen.
     ===================================================================== */

  // Maximum distance (miles) from a student's home to UCR that our partner movers cover.
  const MOVE_RADIUS_MILES = 75;

  // Capacity assumption: 4 two-person partner crews, each completing about 3 moves per day.
  const CREW_COUNT = 4;
  const MOVES_PER_CREW_PER_DAY = 3;
  const SLOTS_PER_DAY = CREW_COUNT * MOVES_PER_CREW_PER_DAY;

  // Crew-time estimate inputs, in hours (drive speed in mph).
  const BASE_HOURS = 1.5;
  const HOURS_PER_BOX = 0.05;
  const HOURS_PER_LARGE_ITEM = 0.25;
  const DRIVE_MPH = 40;

  // Preset home areas with approximate distance to UCR (no map API, no addresses).
  const HOME_AREAS = [
    { id: "riverside", label: "Riverside", miles: 5 },
    { id: "orange-county", label: "Orange County", miles: 40 },
    { id: "los-angeles", label: "Los Angeles", miles: 55 },
    { id: "inland-east", label: "Inland Empire East", miles: 30 },
    { id: "san-diego", label: "San Diego", miles: 95 },
    { id: "bay-area", label: "Bay Area", miles: 400 }
  ];

  // Generic labels on purpose: never real UCR building names.
  const HALLS = [
    { id: "hall-a", label: "Residence hall A (sample)" },
    { id: "hall-b", label: "Residence hall B (sample)" },
    { id: "hall-c", label: "Residence hall C (sample)" }
  ];

  const MOVE_DATES = [
    { id: "2027-09-23", label: "Thu, Sep 23 (sample)" },
    { id: "2027-09-24", label: "Fri, Sep 24 (sample)" },
    { id: "2027-09-25", label: "Sat, Sep 25 (sample)" }
  ];

  const ARRIVAL_WINDOWS = [
    { id: "morning", label: "8–11 AM", startHour: 8 },
    { id: "midday", label: "11 AM–2 PM", startHour: 11 },
    { id: "afternoon", label: "2–5 PM", startHour: 14 }
  ];

  const LARGE_ITEMS = [
    { id: "mini-fridge", label: "Mini-fridge" },
    { id: "tv", label: "TV" },
    { id: "bike", label: "Bike" },
    { id: "desk-chair", label: "Desk chair" },
    { id: "rug", label: "Rug" }
  ];

  // Shared checklist. roommateBrings is the roommate's pre-filled demo plan.
  // yourDefault is the starting choice; it leaves two duplicates to resolve live.
  const CHECKLIST_ITEMS = [
    { id: "mini-fridge", label: "Mini-fridge", noun: "mini-fridge", shared: true, roommateBrings: true, yourDefault: "you" },
    { id: "microwave", label: "Microwave", noun: "microwave", shared: true, roommateBrings: false, yourDefault: "you" },
    { id: "rug", label: "Rug", noun: "rug", shared: true, roommateBrings: true, yourDefault: "you" },
    { id: "tv", label: "TV", noun: "TV", shared: true, roommateBrings: false, yourDefault: "skip" },
    { id: "desk-lamp", label: "Desk lamp", noun: "desk lamp", shared: false, roommateBrings: true, yourDefault: "you" },
    { id: "shower-caddy", label: "Shower caddy", noun: "shower caddy", shared: false, roommateBrings: true, yourDefault: "you" },
    { id: "extension-cord", label: "Extension cord", noun: "extension cord", shared: false, roommateBrings: false, yourDefault: "you" },
    { id: "trash-can", label: "Trash can", noun: "trash can", shared: false, roommateBrings: true, yourDefault: "roommate" },
    { id: "fan", label: "Fan", noun: "fan", shared: false, roommateBrings: false, yourDefault: "you" },
    { id: "storage-bins", label: "Storage bins", noun: "storage bins", shared: false, roommateBrings: false, yourDefault: "you" }
  ];

  // Clearly fictional partners: no real brands or partnerships.
  const PARTNERS = [
    { name: "Sample Bedding Co.", offer: "15% off twin XL sets", note: "Sheets, toppers and pillows" },
    { name: "Example Storage Supply", offer: "10% off under-bed bins", note: "Bins, hangers and door racks" },
    { name: "Placeholder Appliance Shop", offer: "$15 off mini-fridges", note: "Fridges, microwaves and kettles" },
    { name: "Demo Desk & Lighting", offer: "20% off desk lamps", note: "Lamps, organizers and power strips" }
  ];

  const MOVE_STATUSES = ["Booked", "Crew assigned", "Picked up", "En route", "Delivered and set up", "Week 1 check-in", "Week 4 check-in"];
  // The student can still edit the booking until the crew picks up.
  const EDITABLE_STATUSES = ["Booked", "Crew assigned"];

  state.moves ||= [];
  state.checklist ||= {};
  let editingMove = false;
  let samplesOpen = false; // remembers whether the admin sample-bookings group is expanded

  /* ---------- Small helpers ---------- */

  const byId = (list, id) => list.find(item => item.id === id);
  const labelFor = (list, id) => (byId(list, id) || { label: id }).label;
  const plural = (n, word) => n + " " + word + (n === 1 ? "" : /(ch|sh|x)$/.test(word) ? "es" : "s");
  const round2 = (n) => Math.round(n * 100) / 100;

  // 2.75 -> "2 h 45 min"
  function formatHours(hours) {
    const total = Math.round(hours * 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (!h) return m + " min";
    return m ? h + " h " + m + " min" : h + " h";
  }

  // Minutes after midnight -> "9:45 AM"
  function formatClock(minutes) {
    const h24 = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    return (h24 % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h24 >= 12 ? "PM" : "AM");
  }

  // The student's own booking (one per demo profile, never a sample).
  function myBooking() {
    if (!state.studentId) return undefined;
    return state.moves.find(m => !m.sample && m.studentId === state.studentId);
  }

  // Most recent intro request stands in for a confirmed roommate.
  function confirmedRoommate() {
    return state.requests[state.requests.length - 1];
  }

  function roommateName() {
    const move = myBooking();
    return move ? move.roommate : confirmedRoommate().name;
  }

  const isComplete = (move) => move.status === MOVE_STATUSES[MOVE_STATUSES.length - 1];

  // Slots taken on a date. Referrals outside the area don't use one of our partner crews.
  function slotsUsed(date, excludeId) {
    return state.moves.filter(m => m.date === date && !m.outsideRadius && m.id !== excludeId).length;
  }

  function crewLoad(crew, date, excludeId) {
    return state.moves.filter(m => m.crew === crew && m.date === date && m.id !== excludeId).length;
  }

  // First crew with room on that date, or null if every crew is full.
  function pickCrew(date, excludeId) {
    for (let crew = 1; crew <= CREW_COUNT; crew++) {
      if (crewLoad(crew, date, excludeId) < MOVES_PER_CREW_PER_DAY) return crew;
    }
    return null;
  }

  /* ---------- Estimate and timeline ---------- */

  function estimateMove(input) {
    const area = byId(HOME_AREAS, input.area);
    const handlingHours = BASE_HOURS + input.boxes * HOURS_PER_BOX + input.largeItems.length * HOURS_PER_LARGE_ITEM;
    const driveEachWayHours = area.miles / DRIVE_MPH;
    return {
      miles: area.miles,
      outsideRadius: area.miles > MOVE_RADIUS_MILES,
      handlingHours: round2(handlingHours),
      driveEachWayHours: round2(driveEachWayHours),
      totalHours: round2(handlingHours + 2 * driveEachWayHours)
    };
  }

  // Splits on-site time into loading, unloading and setup, and adds the one-way drive.
  // Each step is rounded to 5 minutes so the clock times line up.
  function moveTimeline(move) {
    const toSteps = (hours) => Math.max(5, Math.round((hours * 60) / 5) * 5);
    const handling = move.estimate.handlingHours;
    const largeCount = move.largeItems.length;
    const hall = labelFor(HALLS, move.hall);
    let clock = byId(ARRIVAL_WINDOWS, move.window).startHour * 60;
    const steps = [];
    const add = (title, detail, minutes, meetup) => {
      steps.push({ title, detail, start: clock, end: clock + minutes, meetup });
      clock += minutes;
    };
    add("Partner crew arrives at home", "Two licensed partner movers and a truck arrive at the start of your window.", 0);
    add("Loading", move.boxes + " boxes" + (largeCount ? " and " + plural(largeCount, "large item") : "") + " wrapped and loaded.", toSteps(handling * 0.45));
    add("Drive to campus", move.estimate.miles + " mi at about " + DRIVE_MPH + " mph.", toSteps(move.estimate.driveEachWayHours));
    add("Unload at " + hall, "Everything carried up to the room.", toSteps(handling * 0.35));
    add("Room setup", "Furniture placed, boxes opened where you want them, packaging taken away.", toSteps(handling * 0.2));
    add("Roommate meetup", "Meet " + move.roommate + " in your new room.", 0, true);
    return steps;
  }

  function stepTime(step) {
    return step.end > step.start ? formatClock(step.start) + " – " + formatClock(step.end) : formatClock(step.start);
  }

  /* ---------- Parent updates ---------- */

  function parentMessage(move, status) {
    const date = labelFor(MOVE_DATES, move.date);
    const arrival = labelFor(ARRIVAL_WINDOWS, move.window);
    const hall = labelFor(HALLS, move.hall);
    const movers = move.outsideRadius ? "partner mover" : "partner moving crew";
    switch (status) {
      case "Booked":
        return move.outsideRadius
          ? "Move-in day is set for " + date + ". Home is outside our partner movers' area, so we're lining up another licensed mover and will coordinate the day."
          : "Move-in day is booked for " + date + ", " + arrival + ". Our licensed moving partner will handle the move with a two-person crew and truck.";
      case "Crew assigned":
        return move.crew
          ? "Partner crew " + move.crew + " from our licensed moving partner is assigned to your student's move. We'll message you when they're on the way."
          : "The " + movers + " is confirmed for move-in day. We'll message you when they're on the way.";
      case "Picked up":
        return "Your " + movers + " has picked up the belongings: " + move.boxes + " boxes" + (move.largeItems.length ? " and " + plural(move.largeItems.length, "large item") : "") + ". They're heading out now.";
      case "En route": {
        if (move.outsideRadius) return "On the road to " + hall + ". The partner mover will share an arrival time.";
        const unload = moveTimeline(move)[3];
        return "On the road to " + hall + ". Expected arrival around " + formatClock(unload.start) + ".";
      }
      case "Delivered and set up":
        return "Delivered and set up in " + hall + ". Your student has met their roommate, " + move.roommate + ".";
      case "Week 1 check-in":
        return "Week 1 check-in: we checked in on the room setup and the roommate plan. Next check-in at week 4.";
      default:
        return "Week 4 check-in complete. That wraps up the move-in service. Thanks for trusting Roomiz!";
    }
  }

  // Records the current status as a parent message and returns it.
  function addHistory(move) {
    const entry = { status: move.status, text: parentMessage(move, move.status), when: new Date().toLocaleString() };
    move.history ||= [];
    move.history.push(entry);
    return entry;
  }

  const messageHtml = (entry) =>
    '<li class="phone-msg"><b>' + safe(entry.status) + '</b>' + safe(entry.text) + '<span class="msg-time">' + safe(entry.when) + '</span></li>';

  /* ---------- Move-in tab ---------- */

  function cardHead(letter, headingId, title, intro, extra) {
    return '<div class="movein-card-head"><span class="movein-step" aria-hidden="true">' + letter + '</span>' +
      '<div><h4 id="' + headingId + '">' + safe(title) + '</h4><p>' + safe(intro) + '</p></div>' + (extra || "") + '</div>';
  }

  function renderMoveIn() {
    const area = $("#movein-area");

    // Empty state until the student has requested at least one intro.
    if (!confirmedRoommate()) {
      editingMove = false;
      area.innerHTML =
        '<div class="empty-state"><div class="empty-icon">' + icon("home") + '</div>' +
        '<strong>No roommate yet</strong>' +
        '<p>Request an intro on a match first. Move-in planning starts once you have a roommate.</p>' +
        '<button type="button" id="go-matches" class="btn btn-outline">Go to your matches</button></div>';
      $("#go-matches").addEventListener("click", () => show("matches"));
      return;
    }

    area.innerHTML =
      '<div class="movein-stack">' +
      '<div id="movein-roommate"></div>' +
      '<section class="movein-card" id="movein-book" aria-labelledby="book-heading"></section>' +
      '<section class="movein-card" id="movein-checklist" aria-labelledby="checklist-heading"></section>' +
      '<section class="movein-card" id="movein-partners" aria-labelledby="partners-heading"></section>' +
      '<section class="movein-card" id="movein-timeline" aria-labelledby="timeline-heading"></section>' +
      '<section class="movein-card" id="movein-parent" aria-labelledby="parent-heading"></section>' +
      '</div>';
    renderRoommateBanner();
    renderBookingCard();
    renderChecklistCard();
    renderPartnersCard();
    renderTimelineCard();
    renderParentCard();
  }

  function renderRoommateBanner() {
    const move = myBooking();
    const name = roommateName();
    const pill = move
      ? '<span class="status-pill' + (isComplete(move) ? " done" : "") + '">' + safe(move.status) + '</span>'
      : '<span class="status-pill">Not booked yet</span>';
    $("#movein-roommate").innerHTML =
      '<div class="roommate-banner"><span class="avatar" aria-hidden="true">' + safe(name[0]) + '</span>' +
      '<div><span class="mini-eyebrow">Confirmed roommate (demo)</span><strong>' + safe(name) + '</strong>' +
      '<p>Based on your most recent intro request. In the real service, both students confirm before planning starts.</p></div>' +
      pill + '</div>';
  }

  /* A. Book your move */

  function renderBookingCard() {
    const move = myBooking();
    const locked = Boolean(move) && !editingMove;
    const values = move || { area: "los-angeles", hall: "hall-a", date: MOVE_DATES[0].id, window: "morning", boxes: 15, largeItems: ["mini-fridge", "desk-chair"] };

    const options = (list, selected, labelOf) => list.map(item =>
      '<option value="' + safe(item.id) + '"' + (item.id === selected ? " selected" : "") + '>' + safe(labelOf ? labelOf(item) : item.label) + '</option>'
    ).join("");

    // Block dates that are already full (remaining slots show under the select).
    const dateOptions = MOVE_DATES.map(d => {
      const full = SLOTS_PER_DAY - slotsUsed(d.id, move && move.id) <= 0;
      return '<option value="' + d.id + '"' + (d.id === values.date ? " selected" : "") + (full && d.id !== values.date ? " disabled" : "") + '>' +
        safe(d.label) + (full ? " · full" : "") + '</option>';
    }).join("");

    const largeChips = LARGE_ITEMS.map(item =>
      '<label class="chip"><input type="checkbox" name="large" value="' + item.id + '"' + (values.largeItems.includes(item.id) ? " checked" : "") + '/><span>' + safe(item.label) + '</span></label>'
    ).join("");

    let actions;
    if (!move) {
      actions = '<span class="fine-print">Demo booking: nothing is scheduled, charged or sent.</span>' +
        '<button class="btn btn-primary" type="submit">Book move (demo) ' + icon("arrow") + '</button>';
    } else if (editingMove) {
      actions = '<span class="fine-print">Editing your demo booking.</span>' +
        '<span class="move-buttons"><button type="button" class="btn btn-outline" id="cancel-edit">Cancel</button>' +
        '<button class="btn btn-primary" type="submit">Save changes (demo)</button></span>';
    } else {
      actions = '<span class="booked-note">' + icon("check") + ' Booked (demo) for ' + safe(labelFor(MOVE_DATES, move.date)) + ', ' + safe(labelFor(ARRIVAL_WINDOWS, move.window)) + '.</span>' +
        (EDITABLE_STATUSES.includes(move.status)
          ? '<button type="button" class="btn btn-outline" id="edit-move">Edit booking</button>'
          : '<span class="fine-print">Booking is locked once the partner crew has picked up.</span>');
    }

    $("#movein-book").innerHTML =
      cardHead("A", "book-heading", "Book your move", "Choose sample options. No addresses, phone numbers or names needed.") +
      '<form id="move-form" class="move-layout" novalidate>' +
        '<fieldset class="move-fields"' + (locked ? " disabled" : "") + '>' +
          '<legend class="visually-hidden">Move details</legend>' +
          '<div class="form-grid">' +
            '<label class="field">Home area<select name="area">' + options(HOME_AREAS, values.area, a => a.label + " (" + a.miles + " mi)") + '</select></label>' +
            '<label class="field">Residence hall<select name="hall">' + options(HALLS, values.hall) + '</select></label>' +
            '<label class="field">Move-in date<select name="date" aria-describedby="date-slots">' + dateOptions + '</select>' +
              '<span class="field-hint" id="date-slots"></span></label>' +
            '<label class="field">Arrival window<select name="arrival">' + options(ARRIVAL_WINDOWS, values.window) + '</select></label>' +
            // "for" is needed: <output> is labelable too and would otherwise take the label.
            '<label class="field range-field" for="move-boxes">Number of boxes: <output id="boxes-out" for="move-boxes">' + values.boxes + '</output>' +
              '<input type="range" id="move-boxes" name="boxes" min="5" max="40" step="1" value="' + values.boxes + '"/></label>' +
            '<fieldset class="priority-field"><legend>Large items</legend><div class="chip-group">' + largeChips + '</div></fieldset>' +
          '</div>' +
        '</fieldset>' +
        '<div class="estimate-box" aria-live="polite">' +
          '<h5>Live estimate</h5>' +
          '<p class="estimate-total"><strong id="est-total"></strong><span id="est-total-label"></span></p>' +
          '<ul class="estimate-lines">' +
            '<li><span id="est-handling-label"></span><strong id="est-handling"></strong></li>' +
            '<li><span id="est-drive-label"></span><strong id="est-drive"></strong></li>' +
            '<li><span>Movers</span><strong id="est-crew"></strong></li>' +
          '</ul>' +
          '<p class="estimate-included" id="est-included"></p>' +
          '<p class="radius-notice hidden" id="est-radius">Outside our partner movers\' area. You still get coordination, the checklist and parent updates; we can refer another licensed mover.</p>' +
        '</div>' +
        '<div class="form-action-row">' + actions + '</div>' +
      '</form>';

    const form = $("#move-form");
    form.addEventListener("input", updateEstimate);
    form.addEventListener("submit", (e) => { e.preventDefault(); saveBooking(); });
    $("#edit-move")?.addEventListener("click", () => {
      editingMove = true;
      renderBookingCard();
      $('#move-form select[name="area"]').focus();
    });
    $("#cancel-edit")?.addEventListener("click", () => {
      editingMove = false;
      renderBookingCard();
      $("#edit-move")?.focus();
    });
    updateEstimate();
  }

  function readBookingForm() {
    const fields = $("#move-form").elements;
    return {
      area: fields.area.value,
      hall: fields.hall.value,
      date: fields.date.value,
      window: fields.arrival.value,
      boxes: Number(fields.boxes.value),
      largeItems: $$('#move-form input[name="large"]:checked').map(input => input.value)
    };
  }

  // Updates text in place so screen readers only hear the values that changed.
  function updateEstimate() {
    const input = readBookingForm();
    const est = estimateMove(input);
    $("#boxes-out").textContent = input.boxes;
    const own = myBooking();
    const slotsLeft = SLOTS_PER_DAY - slotsUsed(input.date, own && own.id);
    $("#date-slots").textContent = plural(slotsLeft, "partner crew slot") + " open on this date";
    $("#est-handling-label").textContent = "Load, unload and setup (" + BASE_HOURS + " h base + " + input.boxes + " boxes + " + plural(input.largeItems.length, "large item") + ")";
    $("#est-handling").textContent = formatHours(est.handlingHours);
    $("#est-drive-label").textContent = "Drive time, each way (" + est.miles + " mi at " + DRIVE_MPH + " mph)";
    $("#est-drive").textContent = formatHours(est.driveEachWayHours) + " × 2";
    $("#est-radius").classList.toggle("hidden", !est.outsideRadius);
    if (est.outsideRadius) {
      $("#est-total").textContent = "Partner mover";
      $("#est-total-label").textContent = "referral; they quote their own time";
      $("#est-crew").textContent = "Partner mover (referral)";
      $("#est-included").textContent = "Coordination, checklist and parent updates still included";
    } else {
      $("#est-total").textContent = formatHours(est.totalHours);
      $("#est-total-label").textContent = "estimated partner crew time, including both drives";
      $("#est-crew").textContent = "Licensed partner crew (2 movers + truck)";
      $("#est-included").textContent = "Included in Match + Move-In ($349.99)";
    }
  }

  function saveBooking() {
    const existing = myBooking();
    if (existing && !editingMove) {
      toast("You already have a move booked. Use Edit booking to change it.");
      return;
    }
    const input = readBookingForm();
    const est = estimateMove(input);
    if (!est.outsideRadius && slotsUsed(input.date, existing && existing.id) >= SLOTS_PER_DAY) {
      toast("That move-in date is full in this demo. Pick another date.");
      return;
    }
    const roommate = confirmedRoommate();
    const details = {
      roommate: roommate.name,
      roommateId: roommate.id,
      area: input.area,
      hall: input.hall,
      date: input.date,
      window: input.window,
      boxes: input.boxes,
      largeItems: input.largeItems,
      estimate: { miles: est.miles, handlingHours: est.handlingHours, driveEachWayHours: est.driveEachWayHours, totalHours: est.totalHours },
      outsideRadius: est.outsideRadius
    };

    if (existing) {
      // Keep the assigned crew unless the new date/area means it no longer fits.
      if (est.outsideRadius) existing.crew = null;
      else if (existing.crew && crewLoad(existing.crew, input.date, existing.id) >= MOVES_PER_CREW_PER_DAY) existing.crew = pickCrew(input.date, existing.id);
      Object.assign(existing, details);
      editingMove = false;
      save();
      toast("Booking updated (demo). Nothing was sent.");
    } else {
      if (!state.studentId) state.studentId = "student-" + Date.now();
      const move = {
        id: "move-" + Date.now(),
        studentId: state.studentId,
        student: "You (demo student)",
        ...details,
        status: "Booked",
        crew: null,
        timestamp: new Date().toLocaleString(),
        history: []
      };
      addHistory(move);
      state.moves.push(move);
      save();
      toast("Move booked (demo). No real crew is dispatched.");
    }
    renderMoveIn();
    ($("#edit-move") || $("#move-form button"))?.focus();
  }

  /* B. Shared roommate checklist */

  const checklistChoice = (item) => state.checklist[item.id] || item.yourDefault;

  function renderChecklistCard() {
    const mate = roommateName();
    const rows = CHECKLIST_ITEMS.map(item => {
      const choice = checklistChoice(item);
      const radios = [["you", "You"], ["roommate", "Roommate"], ["skip", "Skip"]].map(([value, label]) =>
        '<label><input type="radio" name="bring-' + item.id + '" value="' + value + '"' + (choice === value ? " checked" : "") + '/><span>' + label + '</span></label>'
      ).join("");
      return '<li class="check-row" data-item="' + item.id + '">' +
        '<div class="check-item"><strong>' + safe(item.label) + '</strong>' +
          (item.shared ? '<span class="tag shared">Shared item</span>' : '<span class="tag">Personal</span>') + '</div>' +
        '<p class="roommate-plan">' + safe(mate) + (item.roommateBrings ? " plans to bring one" : " isn't bringing one") + '</p>' +
        '<fieldset class="seg"><legend class="visually-hidden">Who brings the ' + safe(item.noun) + '?</legend>' + radios + '</fieldset>' +
        '<p class="dup-flag hidden">Duplicate: ' + safe(mate) + ' is also bringing one.</p>' +
        '</li>';
    }).join("");

    $("#movein-checklist").innerHTML =
      cardHead("B", "checklist-heading", "Shared roommate checklist", "Decide who brings what. " + mate + "'s side is pre-filled sample data.") +
      '<div class="dup-counter" id="dup-counter" aria-live="polite"></div>' +
      '<ul class="checklist">' + rows + '</ul>';

    $("#movein-checklist .checklist").addEventListener("change", (e) => {
      const row = e.target.closest(".check-row");
      if (!row) return;
      state.checklist[row.dataset.item] = e.target.value;
      save();
      updateChecklistSummary();
    });
    updateChecklistSummary();
  }

  // A duplicate is a shared item the roommate is bringing that you also plan to bring.
  function updateChecklistSummary() {
    let duplicates = 0, avoided = 0, yours = 0, theirs = 0;
    CHECKLIST_ITEMS.forEach(item => {
      const choice = checklistChoice(item);
      const isDuplicate = item.shared && item.roommateBrings && choice === "you";
      if (isDuplicate) duplicates++;
      if (item.shared && item.roommateBrings && choice !== "you") avoided++;
      if (choice === "you") yours++;
      if (choice === "roommate") theirs++;
      const row = $('.check-row[data-item="' + item.id + '"]');
      row.classList.toggle("has-dup", isDuplicate);
      row.querySelector(".dup-flag").classList.toggle("hidden", !isDuplicate);
    });
    $("#dup-counter").innerHTML =
      '<span class="match-pill">' + plural(avoided, "duplicate") + ' avoided</span>' +
      (duplicates ? '<span class="warn-pill">' + plural(duplicates, "duplicate") + ' to resolve</span>' : "") +
      '<span class="count-note">You bring ' + yours + ' · Roommate brings ' + theirs + '</span>';
  }

  /* C. Partner discounts */

  function renderPartnersCard() {
    $("#movein-partners").innerHTML =
      cardHead("C", "partners-heading", "Partner discounts", "Examples of the dorm-essentials deals we plan to negotiate.", '<span class="illustrative-tag">Illustrative: no real partnerships yet</span>') +
      '<div class="partner-grid">' + PARTNERS.map(p =>
        '<div class="partner-card"><strong>' + safe(p.name) + '</strong><p class="partner-offer">' + safe(p.offer) + '</p><p class="partner-note">' + safe(p.note) + '</p></div>'
      ).join("") + '</div>';
  }

  /* D. Move-day timeline (hidden until a move is booked) */

  function renderTimelineCard() {
    const section = $("#movein-timeline");
    const move = myBooking();
    section.classList.toggle("hidden", !move);
    if (!move) { section.innerHTML = ""; return; }

    if (move.outsideRadius) {
      section.innerHTML =
        cardHead("D", "timeline-heading", "Move-day timeline", "Built from your booking.") +
        '<p class="radius-notice">Your home area is outside our partner movers\' area, so the referred mover sets the move-day schedule. We would add it here once confirmed (demo).</p>';
      return;
    }

    const steps = moveTimeline(move);
    section.innerHTML =
      cardHead("D", "timeline-heading", "Move-day timeline", "Built from your booking. Times assume the partner crew arrives at the start of the " + labelFor(ARRIVAL_WINDOWS, move.window) + " window.") +
      '<ol class="timeline">' + steps.map(step =>
        '<li' + (step.meetup ? ' class="meetup"' : "") + '><span class="tl-time">' + stepTime(step) + '</span><strong>' + safe(step.title) + '</strong><p>' + safe(step.detail) + '</p></li>'
      ).join("") + '</ol>';
  }

  /* E. Parent updates preview */

  function renderParentCard() {
    const move = myBooking();
    const feed = move && move.history && move.history.length
      ? move.history.map(messageHtml).join("")
      : '<li class="phone-empty">Book your move to start parent updates.</li>';

    $("#movein-parent").innerHTML =
      cardHead("E", "parent-heading", "Parent updates preview", "What a parent or guardian would receive at each step. Sample messages only; nothing is sent.") +
      '<div class="parent-layout">' +
        '<ol class="status-steps" id="status-steps" aria-label="Move-in service statuses"></ol>' +
        '<div class="phone"><div class="phone-top">Roomiz updates (sample)</div>' +
          '<ol class="phone-feed" id="parent-feed" aria-live="polite" aria-label="Sample parent messages" tabindex="0">' + feed + '</ol></div>' +
      '</div>' +
      '<div class="form-action-row">' +
        '<span class="fine-print" id="parent-status" tabindex="-1"></span>' +
        '<span class="move-buttons"><span class="match-pill hidden" id="service-complete">Service complete</span>' +
        '<button type="button" class="btn btn-primary" id="advance-status">Advance status (demo) ' + icon("arrow") + '</button></span>' +
      '</div>';

    $("#advance-status").addEventListener("click", advanceStatus);
    const feedEl = $("#parent-feed");
    feedEl.scrollTop = feedEl.scrollHeight;
    renderStatusSteps();
    updateParentControls();
  }

  function renderStatusSteps() {
    const move = myBooking();
    const current = move ? MOVE_STATUSES.indexOf(move.status) : -1;
    $("#status-steps").innerHTML = MOVE_STATUSES.map((status, i) => {
      const cls = i < current ? "done" : i === current ? "current" : "";
      return '<li class="' + cls + '"' + (i === current ? ' aria-current="step"' : "") + '><span class="dot" aria-hidden="true">' +
        (i <= current ? icon("check") : i + 1) + '</span>' + safe(status) + '</li>';
    }).join("");
  }

  // Updates the existing button in place so keyboard focus is not lost.
  function updateParentControls() {
    const move = myBooking();
    const complete = Boolean(move) && isComplete(move);
    $("#parent-status").innerHTML = move ? "Current status: <strong>" + safe(move.status) + "</strong>" : "Book a move to preview parent updates.";
    $("#service-complete").classList.toggle("hidden", !complete);
    $("#advance-status").disabled = !move || complete;
  }

  function advanceStatus() {
    const move = myBooking();
    if (!move || isComplete(move)) return;
    move.status = MOVE_STATUSES[MOVE_STATUSES.indexOf(move.status) + 1];
    if (move.status === "Crew assigned" && !move.crew && !move.outsideRadius) move.crew = pickCrew(move.date, move.id);
    const entry = addHistory(move);
    editingMove = false;
    save();

    // Append only the new message so the live feed announces just that one.
    const feed = $("#parent-feed");
    feed.querySelector(".phone-empty")?.remove();
    feed.insertAdjacentHTML("beforeend", messageHtml(entry));
    feed.scrollTop = feed.scrollHeight;
    renderStatusSteps();
    updateParentControls();
    renderRoommateBanner();
    renderBookingCard();

    if (isComplete(move)) {
      toast("Week 4 check-in previewed. Service complete (demo).");
      $("#parent-status").focus();
    } else {
      toast("Parent update previewed: " + move.status + ". No real message was sent.");
    }
  }

  /* ---------- Demo admin: move-in bookings and capacity ---------- */

  function capacityRowHtml(date) {
    const used = slotsUsed(date.id);
    const ratio = used / SLOTS_PER_DAY;
    const level = ratio >= 1 ? "full" : ratio >= 0.75 ? "warn" : "ok";
    const text = used + " of " + SLOTS_PER_DAY + " slots used";
    return '<div class="capacity-row ' + level + '">' +
      '<div class="capacity-label"><strong>' + safe(date.label) + '</strong><span>' + text + (level === "full" ? " · Full" : "") + '</span></div>' +
      '<div class="capacity-track" role="progressbar" aria-label="' + safe(date.label) + ' partner crew capacity" aria-valuemin="0" aria-valuemax="' + SLOTS_PER_DAY + '" aria-valuenow="' + used + '" aria-valuetext="' + text + '">' +
      '<span style="width:' + Math.min(100, Math.round(ratio * 100)) + '%"></span></div></div>';
  }

  function moveEntryHtml(move) {
    const who = move.student + " + " + move.roommate;
    const details = [
      labelFor(HOME_AREAS, move.area),
      labelFor(MOVE_DATES, move.date) + ", " + labelFor(ARRIVAL_WINDOWS, move.window),
      move.outsideRadius ? "Partner mover referral" : "Est. " + formatHours(move.estimate.totalHours)
    ].join(" · ");

    let crewControl;
    if (move.outsideRadius) {
      crewControl = '<span class="tag">Partner referral</span>';
    } else {
      const crewOptions = [];
      if (!move.crew) crewOptions.push('<option value="">Unassigned</option>');
      for (let crew = 1; crew <= CREW_COUNT; crew++) {
        const load = crewLoad(crew, move.date, move.id);
        const full = load >= MOVES_PER_CREW_PER_DAY && move.crew !== crew;
        crewOptions.push('<option value="' + crew + '"' + (move.crew === crew ? " selected" : "") + (full ? " disabled" : "") + '>Partner crew ' + crew + (full ? " (full)" : " · " + load + "/" + MOVES_PER_CREW_PER_DAY + " that day") + '</option>');
      }
      crewControl = '<label class="crew-field"><span class="visually-hidden">Partner crew for ' + safe(who) + '</span>' +
        '<select class="crew-select" data-move-id="' + safe(move.id) + '">' + crewOptions.join("") + '</select></label>';
    }

    return '<div class="admin-entry move-entry"><div><strong>' + safe(who) + '</strong><p>' + safe(details) + '</p>' +
      '<span class="status-pill' + (isComplete(move) ? " done" : "") + '">' + safe(move.status) + '</span></div>' + crewControl + '</div>';
  }

  function renderAdminMoves() {
    $("#move-count").textContent = state.moves.length;
    $("#admin-capacity").innerHTML =
      '<p class="capacity-note">Partner crew capacity per move-in date: ' + CREW_COUNT + ' partner crews × ' + MOVES_PER_CREW_PER_DAY + ' moves/day = ' + SLOTS_PER_DAY + ' slots. Out-of-area referrals don\'t use a slot.</p>' +
      '<div class="capacity-list">' + MOVE_DATES.map(capacityRowHtml).join("") + '</div>';

    // Real demo bookings are listed first; sample bookings sit in a collapsible
    // group sorted by date and arrival window so they don't bury the student's own.
    const windowIndex = (move) => ARRIVAL_WINDOWS.findIndex(w => w.id === move.window);
    const byDate = (a, b) => a.date.localeCompare(b.date) || windowIndex(a) - windowIndex(b);
    const own = state.moves.filter(m => !m.sample).sort(byDate);
    const samples = state.moves.filter(m => m.sample).sort(byDate);
    let html = own.map(moveEntryHtml).join("");
    if (samples.length) {
      html += '<details class="sample-group"' + (samplesOpen ? " open" : "") + '><summary>' + plural(samples.length, "sample booking") + ' (fictional, for capacity)</summary>' +
        samples.map(moveEntryHtml).join("") + '</details>';
    }
    $("#admin-moves-list").innerHTML = html || '<p class="empty-admin">No move-in bookings yet. Book a move in the Move-in plan tab.</p>';
    $(".sample-group")?.addEventListener("toggle", (e) => { samplesOpen = e.target.open; });
    $$(".crew-select").forEach(select => select.addEventListener("change", () => assignCrew(select)));

    $("#sample-moves").textContent = state.moves.some(m => m.sample) ? "Remove sample peak-week bookings" : "Simulate peak move-in week";
  }

  function assignCrew(select) {
    const move = state.moves.find(m => m.id === select.dataset.moveId);
    const crew = Number(select.value);
    if (!move || !crew) return;
    if (crewLoad(crew, move.date, move.id) >= MOVES_PER_CREW_PER_DAY) {
      toast("Partner crew " + crew + " already has " + MOVES_PER_CREW_PER_DAY + " moves that day.");
      select.value = move.crew || "";
      return;
    }
    move.crew = crew;
    if (move.status === "Booked") {
      move.status = "Crew assigned";
      addHistory(move);
    }
    save();
    renderAdminMoves();
    $('.crew-select[data-move-id="' + move.id + '"]')?.focus();
    toast("Partner crew " + crew + " assigned (demo). No real crew was dispatched.");
  }

  // Fills the sample dates with fictional bookings so the capacity bars show
  // a comfortable day, a busy day (amber) and a full day (red).
  function addSampleMoves() {
    const targets = [9, 12, 4];
    const nearbyAreas = HOME_AREAS.filter(a => a.miles <= MOVE_RADIUS_MILES);
    let n = 0;
    MOVE_DATES.forEach((date, d) => {
      const needed = targets[d] - slotsUsed(date.id);
      for (let i = 0; i < needed; i++) {
        n++;
        const number = String(n).padStart(2, "0");
        const input = {
          area: nearbyAreas[n % nearbyAreas.length].id,
          hall: HALLS[n % HALLS.length].id,
          date: date.id,
          window: ARRIVAL_WINDOWS[n % ARRIVAL_WINDOWS.length].id,
          boxes: 8 + (n * 7) % 28,
          largeItems: LARGE_ITEMS.slice(0, n % 4).map(item => item.id)
        };
        const est = estimateMove(input);
        const crew = n % 4 === 0 ? null : pickCrew(date.id); // leave a few unassigned
        state.moves.push({
          id: "sample-" + Date.now() + "-" + n,
          sample: true,
          studentId: null,
          student: "Sample student " + number,
          roommate: "Sample roommate " + number,
          roommateId: null,
          ...input,
          estimate: { miles: est.miles, handlingHours: est.handlingHours, driveEachWayHours: est.driveEachWayHours, totalHours: est.totalHours },
          outsideRadius: false,
          status: crew ? "Crew assigned" : "Booked",
          crew,
          timestamp: new Date().toLocaleString(),
          history: []
        });
      }
    });
    return n;
  }

  $("#sample-moves").addEventListener("click", () => {
    if (state.moves.some(m => m.sample)) {
      state.moves = state.moves.filter(m => !m.sample);
      toast("Sample peak-week bookings removed.");
    } else {
      const added = addSampleMoves();
      toast(added ? "Added " + added + " fictional bookings to show peak-week capacity." : "Sample dates are already busy.");
    }
    save();
    renderAdminMoves();
  });

  // "See how move-in works" on the package card scrolls to #demo and opens the tab.
  $$("[data-open-movein]").forEach(link => link.addEventListener("click", () => show("movein")));

  /* =====================================================================
     Found elsewhere: outside candidates (internal)
     Possible roommates the team found outside Roomiz. Kept apart from
     Roomiz profiles (own tab, own storage in state.outside, own styling)
     but scored and filtered with the same compatibility() and fitIssues()
     as the matches tab. The tab stays hidden until it's switched on in
     Demo admin. That only hides it: this static demo has no access control.
     ===================================================================== */

  // Where we found someone. To add a source, add a line here: the filter,
  // the form and the labels pick it up. Records whose source is later
  // removed still show, under their saved id.
  const OUTSIDE_SOURCES = [
    { id: "admitted-group", label: "Admitted-student group" },
    { id: "reddit", label: "Reddit" },
    { id: "facebook", label: "Facebook" },
    { id: "candidate-pool", label: "Candidate pool" }
  ];

  const CONTACT_STATUSES = [
    { id: "not-contacted", label: "Not contacted" },
    { id: "reached-out", label: "Reached out" },
    { id: "responded", label: "Responded" },
    { id: "joined", label: "Joined Roomiz" },
    { id: "not-interested", label: "Not interested" }
  ];

  // Why we're allowed to hold this record. Required on every record.
  const INFO_BASIS = [
    { id: "public", label: "They posted it publicly" },
    { id: "direct", label: "They shared it with us directly" }
  ];

  const HOUSING_PREFS = [
    { id: "dorm", label: "Residence hall" },
    { id: "apartment", label: "Off-campus apartment" },
    { id: "either", label: "Either" }
  ];

  // Lifestyle answers use the questionnaire's own options, so both lists are scored on the same scale.
  const questionOptions = (name) => [...$('#profile-form select[name="' + name + '"]').options].map(o => ({ id: o.value, label: o.textContent }));
  const LIFESTYLE_FIELDS = Object.keys(MATCH_WEIGHTS).map(id => ({ id, options: questionOptions(id) }));
  const LIFESTYLE_TITLES = { sleep: "Bedtime", clean: "Cleanliness", noise: "Noise tolerance", study: "Study style", guests: "Guests in shared space" };
  const FACT_TITLES = { sleep: "Bedtime", clean: "Cleanliness", noise: "Noise", study: "Study", guests: "Guests" };

  let outsideFilters = { source: "", status: "", fits: false };
  let editingOutsideId = null; // null: form closed; "new": adding; otherwise the record being edited
  let convertedOpen = false;
  let linkingId = null;

  const roomizUsers = () => window.ROOMIZ_CANDIDATES || [];
  const todayIso = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
  const formatDay = (iso) => iso ? new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  const normalizeHandle = (s) => String(s || "").toLowerCase().replace(/^u\//, "").replace(/[^a-z0-9]/g, "");
  const isWebLink = (s) => { try { return ["http:", "https:"].includes(new URL(s).protocol); } catch { return false; } };
  const activeOutside = () => state.outside.filter(r => !r.linkedUserId);
  const linkedOutside = () => state.outside.filter(r => r.linkedUserId);

  // Same person recorded twice: same post/profile link, or same handle from the same source.
  function findDuplicate(record) {
    return state.outside.find(r => r.id !== record.id && (
      (record.link && r.link && r.link.trim().toLowerCase() === record.link.trim().toLowerCase()) ||
      (r.source === record.source && normalizeHandle(r.handle) === normalizeHandle(record.handle))
    ));
  }

  // Roomiz accounts whose first name or handle appears in the outside handle.
  function looksLike(record, user) {
    const handle = normalizeHandle(record.handle);
    const first = normalizeHandle(user.name.split(" ")[0]);
    return first.length > 2 && handle.includes(first);
  }

  /* ---------- Tab and filters (static markup in index.html) ---------- */

  function applyInternalVisibility() {
    $("#tab-outside").classList.toggle("hidden", !state.showInternal);
    if (!state.showInternal && !$("#panel-outside").classList.contains("hidden")) show("admin");
  }

  const selectOptions = (list, selected, blankLabel) =>
    (blankLabel !== undefined ? '<option value="">' + safe(blankLabel) + '</option>' : "") +
    list.map(item => '<option value="' + safe(item.id) + '"' + (String(item.id) === String(selected) ? " selected" : "") + '>' + safe(item.label) + '</option>').join("");

  $("#outside-source").innerHTML = selectOptions(OUTSIDE_SOURCES, "", "All sources");
  $("#outside-status").innerHTML = selectOptions(CONTACT_STATUSES.filter(s => s.id !== "joined"), "", "All open statuses");
  $("#outside-source").addEventListener("change", e => { outsideFilters.source = e.target.value; renderOutsideList(); });
  $("#outside-status").addEventListener("change", e => { outsideFilters.status = e.target.value; renderOutsideList(); });
  $("#outside-fit").addEventListener("change", e => { outsideFilters.fits = e.target.checked; renderOutsideList(); });
  $("#outside-add").addEventListener("click", () => { editingOutsideId = "new"; renderOutsideForm(); $("#outside-form input[name=handle]").focus(); });

  function renderOutside() {
    const p = state.profile;
    $("#outside-fit").disabled = !p;
    if (!p) { $("#outside-fit").checked = false; outsideFilters.fits = false; }
    $("#outside-scoring").innerHTML = p
      ? icon("star") + ' Scored against the demo profile with the same compatibility formula as <strong>2. Your matches</strong>. Missing lifestyle answers give a <em>limited info</em> score.'
      : icon("star") + ' Complete <strong>1. Your profile</strong> to score these candidates against it.';
    renderOutsideForm();
    renderOutsideList();
  }

  /* ---------- Candidate cards ---------- */

  function scoreHtml(record) {
    const p = state.profile;
    if (!p) return { pill: '<span class="score-pill">No profile yet</span>', note: "" };
    const result = compatibility(record, p);
    const missing = result.missing.map(f => FACTOR_LABELS[f]).join(", ");
    if (result.level === "none") {
      return {
        pill: '<span class="score-pill">Not enough info</span>',
        note: "Not enough info to score: we know " + result.factors + " of " + result.total + " lifestyle answers and need at least " + MIN_SCORE_FACTORS + "."
      };
    }
    if (result.level === "limited") {
      return {
        pill: '<span class="match-pill limited" title="Limited info: based on ' + result.factors + ' of ' + result.total + ' factors">~' + result.score + '%* <span>limited</span></span>',
        note: "Limited info: scored on " + result.factors + " of " + result.total + " lifestyle answers. Unknown: " + missing + "."
      };
    }
    return { pill: '<span class="match-pill">' + result.score + '%*</span>', note: "" };
  }

  function outsideCardHtml(record) {
    const p = state.profile;
    const score = scoreHtml(record);
    const issues = p ? fitIssues(record, p) : [];
    const facts = LIFESTYLE_FIELDS.map(f => {
      const value = record[f.id];
      return known(value)
        ? '<span>' + safe(FACT_TITLES[f.id]) + ': ' + safe(labelFor(f.options, String(value))) + '</span>'
        : '<span class="unknown">' + safe(FACT_TITLES[f.id]) + ': unknown</span>';
    }).join("");
    const detail = (label, value) => '<div><dt>' + label + '</dt><dd>' + (known(value) ? safe(value) : '<span class="unknown">Unknown</span>') + '</dd></div>';
    const link = isWebLink(record.link)
      ? '<a class="outside-link" href="' + safe(record.link) + '" target="_blank" rel="noopener noreferrer nofollow">Original post or profile ↗</a>'
      : '<span class="unknown">No link saved</span>';

    return '<article class="candidate-card outside-card" data-id="' + safe(record.id) + '">' +
      '<div class="candidate-heading"><span class="avatar outside-avatar" aria-hidden="true">' + safe((String(record.handle).replace(/^u\//, "") || "?")[0].toUpperCase()) + '</span>' +
        '<div><strong>' + safe(record.handle) + '</strong><p><span class="outside-badge">Found elsewhere · not a Roomiz user</span></p></div>' + score.pill + '</div>' +
      '<div class="outside-meta"><span class="source-tag" data-source="' + safe(record.source) + '">' + safe(labelFor(OUTSIDE_SOURCES, record.source)) + '</span>' +
        '<span>Found ' + safe(formatDay(record.foundOn)) + '</span>' + link + '</div>' +
      '<dl class="outside-details">' +
        detail("School", record.school) +
        detail("Move-in", formatDay(record.moveIn)) +
        detail("Budget", known(record.budget) ? "$" + Number(record.budget).toLocaleString() + "/mo" : "") +
        detail("Housing", known(record.housing) ? labelFor(HOUSING_PREFS, record.housing) : "") +
        detail("Location", record.location) +
      '</dl>' +
      '<div class="candidate-facts">' + facts + '</div>' +
      (record.notes ? '<p class="outside-notes">' + safe(record.notes) + '</p>' : "") +
      (score.note ? '<p class="score-note">' + safe(score.note) + '</p>' : "") +
      (issues.length ? '<p class="fit-note">' + safe(issues.join(". ")) + '.</p>' : "") +
      '<p class="basis-note">' + icon("shield") + ' ' + safe(labelFor(INFO_BASIS, record.basis)) + '</p>' +
      interestBoxHtml(record) +
      '<div class="outside-actions">' +
        '<label class="status-field">Contact status<select class="contact-status" data-id="' + safe(record.id) + '">' + selectOptions(CONTACT_STATUSES, record.status) + '</select></label>' +
        '<span class="move-buttons">' +
          '<button type="button" class="btn btn-outline btn-small outside-link-account" data-id="' + safe(record.id) + '">Link to Roomiz account</button>' +
          '<button type="button" class="btn btn-outline btn-small outside-edit" data-id="' + safe(record.id) + '">Edit</button>' +
          '<button type="button" class="text-button outside-delete" data-id="' + safe(record.id) + '">Delete</button>' +
        '</span>' +
      '</div>' +
    '</article>';
  }

  function linkedEntryHtml(record) {
    const user = byId(roomizUsers(), record.linkedUserId);
    return '<div class="admin-entry"><div><strong>' + safe(record.handle) + ' → ' + safe(user ? user.name : record.linkedUserId) + '</strong>' +
      '<p>' + safe(labelFor(OUTSIDE_SOURCES, record.source)) + ' · found ' + safe(formatDay(record.foundOn)) + ' · linked ' + safe(formatDay(record.linkedAt)) + '</p>' +
      '<span class="roomiz-badge">Merged into Roomiz profile</span></div>' +
      '<button type="button" class="btn btn-outline btn-small outside-unlink" data-id="' + safe(record.id) + '">Unlink</button></div>';
  }

  function renderOutsideList() {
    const p = state.profile;
    let list = activeOutside()
      .filter(r => !outsideFilters.source || r.source === outsideFilters.source)
      .filter(r => !outsideFilters.status || r.status === outsideFilters.status)
      .filter(r => !(outsideFilters.fits && p) || !fitIssues(r, p).length);
    // Best scores first, then unscored ones; "Not interested" always last; ties newest first.
    const scoreOf = (r) => (p ? compatibility(r, p).score : null) ?? -1;
    const parked = (r) => r.status === "not-interested" ? 1 : 0;
    list = list.sort((a, b) => parked(a) - parked(b) || scoreOf(b) - scoreOf(a) || String(b.foundOn).localeCompare(String(a.foundOn)));

    const total = activeOutside().length;
    let html = '<p class="outside-count">' + plural(list.length, "outside candidate") + (list.length !== total ? " of " + total + " shown" : "") + '</p>';
    html += list.length
      ? '<div class="matches-grid">' + list.map(outsideCardHtml).join("") + '</div><p class="fine-print">*Scores are illustrative and use the same formula as Roomiz matches. ~ marks a limited-info score.</p>'
      : '<div class="empty-state"><div class="empty-icon">' + icon("search") + '</div><strong>No outside candidates here</strong><p>' + (total ? "Change the filters to see more." : "Add someone you found in a group, on Reddit or Facebook, or from the candidate pool.") + '</p></div>';

    const linked = linkedOutside();
    if (linked.length) {
      html += '<details class="sample-group" id="outside-converted"' + (convertedOpen ? " open" : "") + '><summary>' +
        plural(linked.length, "candidate") + ' joined Roomiz and linked to their account</summary>' + linked.map(linkedEntryHtml).join("") + '</details>';
    }
    $("#outside-list").innerHTML = html;

    $("#outside-converted")?.addEventListener("toggle", e => { convertedOpen = e.target.open; });
    $$(".contact-status").forEach(select => select.addEventListener("change", () => changeContactStatus(select)));
    $$(".outside-link-account").forEach(btn => btn.addEventListener("click", () => openLinkDialog(btn.dataset.id)));
    $$(".outside-edit").forEach(btn => btn.addEventListener("click", () => {
      editingOutsideId = btn.dataset.id;
      renderOutsideForm();
      $("#outside-form-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
      $("#outside-form input[name=handle]").focus();
    }));
    $$(".outside-delete").forEach(btn => btn.addEventListener("click", () => deleteOutside(btn.dataset.id)));
    $$(".outside-unlink").forEach(btn => btn.addEventListener("click", () => unlinkOutside(btn.dataset.id)));
    $$(".tell-candidate").forEach(btn => btn.addEventListener("click", () => tellCandidate(btn.dataset.id)));
  }

  function changeContactStatus(select) {
    const record = byId(state.outside, select.dataset.id);
    if (!record) return;
    // "Joined Roomiz" is only reached by linking, so the record can't drift from the account.
    if (select.value === "joined") { select.value = record.status; openLinkDialog(record.id); return; }
    record.status = select.value;
    save();
    toast("Contact status for " + record.handle + ": " + labelFor(CONTACT_STATUSES, record.status) + ".");
    if (outsideFilters.status) renderOutsideList();
  }

  function deleteOutside(id) {
    const record = byId(state.outside, id);
    if (!record || !confirm("Delete the record for " + record.handle + "? This removes everything we saved about them.")) return;
    state.outside = state.outside.filter(r => r.id !== id);
    // Waiting interest has nobody left to match with; matches already made stay.
    state.outsideInterest = state.outsideInterest.filter(i => i.candidateId !== id || i.status === "matched");
    if (editingOutsideId === id) editingOutsideId = null;
    save();
    renderOutside();
    toast("Record deleted.");
  }

  /* ---------- Add and edit form ---------- */

  function renderOutsideForm() {
    const wrap = $("#outside-form-wrap");
    if (!editingOutsideId) { wrap.innerHTML = ""; return; }
    const isNew = editingOutsideId === "new";
    const r = isNew ? { foundOn: todayIso(), status: "not-contacted", source: OUTSIDE_SOURCES[0].id } : byId(state.outside, editingOutsideId);
    if (!r) { editingOutsideId = null; wrap.innerHTML = ""; return; }
    const val = (v) => known(v) ? safe(v) : "";
    const lifestyle = LIFESTYLE_FIELDS.map(f =>
      '<label class="field">' + safe(LIFESTYLE_TITLES[f.id]) + '<select name="' + f.id + '">' + selectOptions(f.options, r[f.id], "Unknown") + '</select></label>'
    ).join("");

    wrap.innerHTML =
      '<section class="movein-card outside-form-card" aria-labelledby="outside-form-heading">' +
        cardHead(isNew ? "+" : "✎", "outside-form-heading", isNew ? "Add an outside candidate" : "Edit " + r.handle,
          "Only what they posted publicly or told us directly. Leave anything you don't know blank: blanks are scored as unknown, never guessed.") +
        '<form id="outside-form" class="outside-form" novalidate>' +
          '<div class="form-grid">' +
            '<label class="field">Name or handle *<input name="handle" required maxlength="80" value="' + val(r.handle) + '" placeholder="e.g. u/sleepy_bear or Jamie R."/></label>' +
            '<label class="field">Source *<select name="source" required>' + selectOptions(OUTSIDE_SOURCES, r.source) + '</select></label>' +
            '<label class="field">Link to original post or profile<input name="link" type="url" maxlength="300" value="' + val(r.link) + '" placeholder="https://…"/></label>' +
            '<label class="field">Date found *<input name="foundOn" type="date" required value="' + val(r.foundOn) + '"/></label>' +
            '<label class="field">School<input name="school" maxlength="80" value="' + val(r.school) + '"/></label>' +
            '<label class="field">Move-in date<input name="moveIn" type="date" value="' + val(r.moveIn) + '"/></label>' +
            '<label class="field">Monthly budget ($)<input name="budget" type="number" min="0" step="25" value="' + val(r.budget) + '"/></label>' +
            '<label class="field">Housing preference<select name="housing">' + selectOptions(HOUSING_PREFS, r.housing, "Unknown") + '</select></label>' +
            '<label class="field wide">Location preference<input name="location" maxlength="120" value="' + val(r.location) + '" placeholder="e.g. walking distance to campus"/></label>' +
          '</div>' +
          '<fieldset class="outside-fieldset"><legend>Lifestyle (used for scoring)</legend><div class="form-grid">' + lifestyle + '</div></fieldset>' +
          '<label class="field wide">Lifestyle notes<textarea name="notes" rows="3" maxlength="500" placeholder="What they said about themselves, in brief.">' + val(r.notes) + '</textarea>' +
            '<span class="field-hint">Skip health, religion, ethnicity, sexuality and other sensitive details even if they posted them, and never add phone numbers or emails.</span></label>' +
          '<div class="form-grid">' +
            '<label class="field">Contact status<select name="status">' + selectOptions(CONTACT_STATUSES.filter(s => s.id !== "joined" || r.status === "joined"), r.status) + '</select></label>' +
            '<label class="field">Where this info came from *<select name="basis" required>' + selectOptions(INFO_BASIS, r.basis, "Choose one") + '</select></label>' +
          '</div>' +
          '<p class="form-note" id="outside-form-note" aria-live="polite"></p>' +
          '<div class="form-action-row"><span class="fine-print">Saved in this browser only.</span>' +
            '<span class="move-buttons"><button type="button" class="btn btn-outline" id="outside-cancel">Cancel</button>' +
            '<button type="submit" class="btn btn-primary">' + (isNew ? "Add candidate" : "Save changes") + '</button></span></div>' +
        '</form>' +
      '</section>';

    $("#outside-cancel").addEventListener("click", () => { editingOutsideId = null; renderOutsideForm(); $("#outside-add").focus(); });
    $("#outside-form").addEventListener("submit", e => { e.preventDefault(); saveOutside(); });
  }

  function saveOutside() {
    const form = new FormData($("#outside-form"));
    const text = (name) => String(form.get(name) || "").trim();
    const note = $("#outside-form-note");
    const data = {
      handle: text("handle"), source: text("source"), link: text("link"), foundOn: text("foundOn"),
      school: text("school"), moveIn: text("moveIn"), budget: text("budget") === "" ? "" : Number(text("budget")),
      housing: text("housing"), location: text("location"), notes: text("notes"),
      status: text("status"), basis: text("basis")
    };
    LIFESTYLE_FIELDS.forEach(f => { data[f.id] = text(f.id); });

    if (!data.handle) { note.textContent = "Add a name or handle."; return; }
    if (!data.foundOn) { note.textContent = "Add the date you found them."; return; }
    if (data.link && !isWebLink(data.link)) { note.textContent = "The link must start with http:// or https://."; return; }
    if (data.budget !== "" && !(data.budget >= 0)) { note.textContent = "Budget must be a positive number."; return; }
    if (!data.basis) { note.textContent = "Choose where this info came from. If it wasn't posted publicly or given to us, don't save it."; return; }

    const isNew = editingOutsideId === "new";
    const id = isNew ? "out-" + Date.now() : editingOutsideId;
    const duplicate = findDuplicate({ ...data, id });
    if (duplicate) {
      const where = duplicate.linkedUserId ? " (already linked to a Roomiz account)" : "";
      if (!confirm("This looks like " + duplicate.handle + " from " + labelFor(OUTSIDE_SOURCES, duplicate.source) + where + ". Save anyway as a separate record?")) return;
    }

    if (isNew) state.outside.push({ id, ...data, linkedUserId: null, linkedAt: null });
    else Object.assign(byId(state.outside, id), data);
    editingOutsideId = null;
    save();
    renderOutside();
    toast((isNew ? "Added " : "Saved ") + data.handle + " to Found elsewhere.");
  }

  /* ---------- Conversion: link an outside record to a Roomiz account ---------- */

  function openLinkDialog(id) {
    const record = byId(state.outside, id);
    if (!record) return;
    linkingId = id;
    const users = roomizUsers();
    const suggested = users.filter(u => looksLike(record, u));
    const others = users.filter(u => !suggested.includes(u));
    const option = (u, tag) => {
      const already = linkedOutside().filter(r => r.linkedUserId === u.id).length;
      return '<option value="' + safe(u.id) + '">' + safe(u.name) + (tag ? " · " + tag : "") + (already ? " · already has " + plural(already, "linked record") : "") + '</option>';
    };
    $("#link-user").innerHTML =
      (suggested.length ? '<optgroup label="Possible matches">' + suggested.map(u => option(u, "name matches handle")).join("") + '</optgroup>' : "") +
      '<optgroup label="All Roomiz accounts (demo)">' + others.map(u => option(u)).join("") + '</optgroup>';
    $("#link-description").textContent = "Pick the Roomiz account " + record.handle + " (" + labelFor(OUTSIDE_SOURCES, record.source) + ") signed up with.";
    $("#link-dialog").showModal();
  }

  function linkOutside() {
    const record = byId(state.outside, linkingId);
    const user = byId(roomizUsers(), $("#link-user").value);
    if (!record || !user) return;
    // Merge: the Roomiz profile becomes the main record. This one stays only as
    // a note of where we found them, and leaves the outside list so the person
    // never shows twice. Exact duplicates (same link or handle) are merged too.
    const group = [record, ...activeOutside().filter(r => r !== record && (
      (record.link && r.link && r.link.toLowerCase() === record.link.toLowerCase()) || normalizeHandle(r.handle) === normalizeHandle(record.handle)))];
    group.forEach(r => { r.linkedUserId = user.id; r.linkedAt = todayIso(); r.status = "joined"; });
    const created = createMatchesOnJoin(group, user);
    save();
    linkingId = null;
    $("#link-dialog").close();
    renderOutside();
    toast(record.handle + " linked to " + user.name + "'s Roomiz account" + (group.length > 1 ? " (with " + plural(group.length - 1, "duplicate record") + ")" : "") +
      (created.length ? ". " + plural(created.length, "match") + " created and both sides notified (demo)." : "."));
  }

  function unlinkOutside(id) {
    const record = byId(state.outside, id);
    if (!record) return;
    const removed = undoMatchesOnUnlink(record);
    record.linkedUserId = null;
    record.linkedAt = null;
    record.status = "responded";
    save();
    renderOutside();
    toast(record.handle + " unlinked and back in Found elsewhere" + (removed ? "; " + plural(removed, "automatic match") + " undone." : "."));
  }

  $("#link-confirm").addEventListener("click", linkOutside);
  $("#link-cancel").addEventListener("click", () => $("#link-dialog").close());
  $("#link-close").addEventListener("click", () => $("#link-dialog").close());
  $("#link-dialog").addEventListener("close", () => { linkingId = null; });

  /* ---------- Connection flow: "I'm interested" → notify team → match on join ----------
     Students see outside candidates in "2. Your matches" without any handle,
     link or contact details, and can say they're interested. That notifies
     the team, and the count lets the team tell the candidate how many
     students want to connect. When the candidate joins and is linked, every
     waiting student is matched with them automatically and both sides are
     notified. Nothing is really sent: notifications are listed in Demo admin. */

  const DEMO_STUDENT_NAME = "You (demo student)";

  function ensureStudentId() {
    if (!state.studentId) state.studentId = "student-" + Date.now();
    return state.studentId;
  }

  function notify(note) {
    state.notifications.push({ id: "note-" + Date.now() + "-" + state.notifications.length, when: new Date().toLocaleString(), read: false, ...note });
  }

  const waitingInterest = (candidateId) => state.outsideInterest.filter(i => i.candidateId === candidateId && i.status === "waiting");
  const myInterest = (candidateId) => state.studentId && state.outsideInterest.find(i => i.candidateId === candidateId && i.studentId === state.studentId);
  const myConnections = () => state.studentId ? state.connections.filter(c => c.studentId === state.studentId) : [];
  const myNotifications = () => state.studentId ? state.notifications.filter(n => n.to === "student" && n.studentId === state.studentId) : [];

  // What students may see: a first name if the record has one, otherwise just the source.
  // Never the handle (on Reddit that's a way to message them) or the link.
  function publicName(record) {
    const handle = String(record.handle).replace(/\(sample\)/i, "").trim();
    return /\s/.test(handle) && !/^u\//.test(handle) ? handle.split(/\s+/)[0] : labelFor(OUTSIDE_SOURCES, record.source) + " member";
  }

  /* Student side, rendered inside renderMatches() */

  function studentUpdatesHtml() {
    const unread = myNotifications().filter(n => !n.read).reverse();
    if (!unread.length) return "";
    return '<section class="updates-box" aria-label="Updates for you"><div class="updates-head"><strong>' + icon("star") + ' Updates for you</strong>' +
      '<button type="button" class="text-button" id="updates-read">Mark as read</button></div>' +
      '<ul>' + unread.map(n => '<li>' + safe(n.text) + '<span class="msg-time">' + safe(n.when) + '</span></li>').join("") + '</ul></section>';
  }

  function connectionsHtml() {
    const mine = myConnections();
    if (!mine.length) return "";
    return '<section class="connections-box" aria-labelledby="connections-heading"><h4 id="connections-heading">New matches from people you were interested in</h4>' +
      mine.map(c => '<div class="admin-entry"><div><strong>' + safe(c.userName) + '</strong><p>Joined Roomiz after you showed interest · matched ' + safe(c.when) + '</p></div>' +
        '<button class="btn btn-outline btn-small request-intro" data-id="' + safe(c.userId) + '">Request intro ' + icon("arrow") + '</button></div>').join("") +
      '</section>';
  }

  function outsideForStudentHtml() {
    const p = state.profile;
    const list = activeOutside()
      .filter(r => r.status !== "not-interested" && !fitIssues(r, p).length)
      .map(r => ({ r, result: compatibility(r, p) }))
      .filter(x => x.result.level !== "none")
      .sort((a, b) => b.result.score - a.result.score);
    if (!list.length) return "";
    return '<section class="outside-student" aria-labelledby="outside-student-heading">' +
      '<div class="outside-student-head"><div><h4 id="outside-student-heading">Also found outside Roomiz</h4>' +
      '<p>People our team found in admitted-student groups, on Reddit and on Facebook who haven\'t joined Roomiz yet. Tap <strong>I\'m interested</strong> and we\'ll reach out to them. If they join, you\'re matched automatically. We never share their contact details.</p></div>' +
      '<span class="demo-badge internal-badge">NOT ON ROOMIZ YET</span></div>' +
      '<div class="matches-grid">' + list.map(x => studentOutsideCardHtml(x.r)).join("") + '</div></section>';
  }

  function studentOutsideCardHtml(record) {
    const score = scoreHtml(record);
    const mine = myInterest(record.id);
    const facts = LIFESTYLE_FIELDS.filter(f => known(record[f.id]))
      .map(f => '<span>' + safe(FACT_TITLES[f.id]) + ': ' + safe(labelFor(f.options, String(record[f.id]))) + '</span>').join("");
    const meta = [
      known(record.moveIn) ? "Moving in " + formatDay(record.moveIn) : "",
      known(record.housing) ? labelFor(HOUSING_PREFS, record.housing) : "",
      known(record.budget) ? "$" + Number(record.budget).toLocaleString() + "/mo" : ""
    ].filter(Boolean).join(" · ");
    return '<article class="candidate-card outside-card">' +
      '<div class="candidate-heading"><span class="avatar outside-avatar" aria-hidden="true">?</span>' +
        '<div><strong>' + safe(publicName(record)) + '</strong><p><span class="outside-badge">Found elsewhere · not on Roomiz yet</span></p></div>' + score.pill + '</div>' +
      '<div class="outside-meta"><span class="source-tag" data-source="' + safe(record.source) + '">' + safe(labelFor(OUTSIDE_SOURCES, record.source)) + '</span>' + (meta ? '<span>' + safe(meta) + '</span>' : "") + '</div>' +
      (record.notes ? '<p class="outside-notes">' + safe(record.notes) + '</p>' : "") +
      '<div class="candidate-facts">' + facts + '</div>' +
      (score.note ? '<p class="score-note">' + safe(score.note) + '</p>' : "") +
      (mine
        ? '<button type="button" class="btn btn-primary interest-btn is-interested" data-id="' + safe(record.id) + '" aria-pressed="true">' + icon("check") + ' Interested · tap to withdraw</button>' +
          '<p class="interest-note">The Roomiz team has been told. You\'ll be matched automatically if they join.</p>'
        : '<button type="button" class="btn btn-outline interest-btn" data-id="' + safe(record.id) + '" aria-pressed="false">I\'m interested ' + icon("arrow") + '</button>') +
    '</article>';
  }

  function toggleInterest(candidateId) {
    const record = byId(state.outside, candidateId);
    if (!record || record.linkedUserId) return;
    const studentId = ensureStudentId();
    const existing = myInterest(candidateId);
    if (existing) {
      state.outsideInterest = state.outsideInterest.filter(i => i !== existing);
      notify({ to: "team", candidateId, text: DEMO_STUDENT_NAME + " withdrew interest in " + record.handle + ". " + plural(waitingInterest(candidateId).length, "student") + " still interested." });
      toast("Interest withdrawn.");
    } else {
      state.outsideInterest.push({ id: "int-" + Date.now(), candidateId, studentId, studentName: DEMO_STUDENT_NAME, when: new Date().toLocaleString(), status: "waiting" });
      notify({ to: "team", candidateId, text: DEMO_STUDENT_NAME + " is interested in " + record.handle + " (" + labelFor(OUTSIDE_SOURCES, record.source) + "). " + plural(waitingInterest(candidateId).length, "student") + " interested so far." });
      toast("Interest sent to the Roomiz team (demo). We'll match you if they join.");
    }
    save();
    renderMatches();
    $('.interest-btn[data-id="' + candidateId + '"]')?.focus();
  }

  /* Team side: count, who's waiting, and telling the candidate */

  function interestBoxHtml(record) {
    const waiting = waitingInterest(record.id);
    if (!waiting.length) return '<div class="interest-box empty"><strong>No student interest yet</strong></div>';
    return '<div class="interest-box"><strong>' + icon("users") + ' ' + plural(waiting.length, "student") + ' want to connect</strong>' +
      '<p>' + safe(waiting.map(i => i.studentName).join(", ")) + '</p>' +
      (record.toldCount ? '<p class="told-note">Told them ' + record.toldCount + ' on ' + safe(formatDay(record.toldOn)) + '</p>' : "") +
      '<button type="button" class="btn btn-outline btn-small tell-candidate" data-id="' + safe(record.id) + '"' + (record.toldCount === waiting.length ? " disabled" : "") + '>' +
        'Tell them ' + waiting.length + ' want to connect (demo)</button></div>';
  }

  function tellCandidate(candidateId) {
    const record = byId(state.outside, candidateId);
    const count = waitingInterest(candidateId).length;
    if (!record || !count) return;
    notify({ to: "candidate", candidateId, text: "To " + record.handle + " via " + labelFor(OUTSIDE_SOURCES, record.source) + ": " + plural(count, "student") + " on Roomiz would like to connect with you as a possible roommate. Join Roomiz and we'll match you with them." });
    record.toldCount = count;
    record.toldOn = todayIso();
    if (record.status === "not-contacted") record.status = "reached-out";
    save();
    renderOutsideList();
    toast("Message to " + record.handle + " logged in Demo admin (demo, nothing sent).");
  }

  /* On join: every waiting student is matched with the new Roomiz account */

  function createMatchesOnJoin(records, user) {
    const ids = records.map(r => r.id);
    const created = [];
    state.outsideInterest.filter(i => ids.includes(i.candidateId) && i.status === "waiting").forEach(i => {
      i.status = "matched";
      i.userId = user.id;
      // Interest in two duplicate records of the same person still makes one match.
      if (state.connections.some(c => c.studentId === i.studentId && c.userId === user.id)) return;
      const connection = { id: "conn-" + Date.now() + "-" + created.length, studentId: i.studentId, studentName: i.studentName, userId: user.id, userName: user.name, candidateId: i.candidateId, when: new Date().toLocaleString() };
      state.connections.push(connection);
      created.push(connection);
      notify({ to: "student", studentId: i.studentId, studentName: i.studentName, text: user.name + " just joined Roomiz. You were interested, so you're now matched. Request an intro when you're ready." });
    });
    if (created.length) {
      const names = created.map(c => c.studentName).join(", ");
      notify({ to: "member", userId: user.id, text: "Welcome to Roomiz, " + user.name + "! You're matched with " + plural(created.length, "student") + " who wanted to connect with you: " + names + "." });
      notify({ to: "team", text: user.name + " joined Roomiz and was matched automatically with " + plural(created.length, "interested student") + ": " + names + "." });
    }
    return created;
  }

  // Unlink is for fixing a wrong link, so the matches it made are taken back.
  function undoMatchesOnUnlink(record) {
    const userId = record.linkedUserId;
    const affected = state.outsideInterest.filter(i => i.candidateId === record.id && i.status === "matched" && i.userId === userId);
    let removed = 0;
    affected.forEach(i => {
      i.status = "waiting";
      delete i.userId;
      // Keep the match if the student also showed interest in another record still linked to this account.
      const stillBacked = state.outsideInterest.some(o => o !== i && o.studentId === i.studentId && o.userId === userId && o.status === "matched" && o.candidateId !== record.id);
      if (stillBacked) return;
      const before = state.connections.length;
      state.connections = state.connections.filter(c => !(c.studentId === i.studentId && c.userId === userId));
      if (state.connections.length < before) {
        removed++;
        const user = byId(roomizUsers(), userId);
        notify({ to: "student", studentId: i.studentId, studentName: i.studentName, text: "Correction: your match with " + (user ? user.name : "a new member") + " was made by mistake and has been removed. Your interest is still on file." });
      }
    });
    if (removed) notify({ to: "team", text: record.handle + " was unlinked; " + plural(removed, "automatic match") + " undone." });
    return removed;
  }

  /* Demo admin: notification log */

  function recipientLabel(n) {
    if (n.to === "team") return "Roomiz team";
    if (n.to === "student") return n.studentId === state.studentId ? DEMO_STUDENT_NAME : (n.studentName || "Student");
    if (n.to === "member") { const u = byId(roomizUsers(), n.userId); return (u ? u.name : "New member") + " (new member)"; }
    const r = byId(state.outside, n.candidateId);
    return (r ? r.handle : "Outside candidate") + " (outside candidate)";
  }

  function renderAdminNotifications() {
    const notes = [...state.notifications].reverse();
    const unread = state.notifications.filter(n => n.to === "team" && !n.read).length;
    $("#team-unread").textContent = unread;
    $("#notes-read").disabled = !unread;
    $("#admin-notes").innerHTML = notes.length
      ? '<ul class="note-list">' + notes.map(n =>
          '<li class="' + (n.to === "team" && !n.read ? "unread" : "") + '"><span class="note-to" data-to="' + safe(n.to) + '">To ' + safe(recipientLabel(n)) + '</span>' +
          '<p>' + safe(n.text) + '</p><span class="msg-time">' + safe(n.when) + '</span></li>').join("") + '</ul>'
      : '<p class="empty-admin">No notifications yet. Tap I\'m interested on an outside candidate in 2. Your matches.</p>';
  }

  $("#notes-read").addEventListener("click", () => {
    state.notifications.forEach(n => { if (n.to === "team") n.read = true; });
    save();
    renderAdminNotifications();
  });

  /* ---------- Demo admin: counts and the internal-tab switch ---------- */

  function renderAdminOutside() {
    $("#outside-count").textContent = activeOutside().length;
    $("#outside-linked-count").textContent = linkedOutside().length;
    $("#toggle-internal").checked = Boolean(state.showInternal);
  }

  $("#toggle-internal").addEventListener("change", e => {
    state.showInternal = e.target.checked;
    save();
    applyInternalVisibility();
    toast(state.showInternal ? "Found elsewhere tab is now visible in this browser." : "Found elsewhere tab hidden.");
  });
  applyInternalVisibility();

  /* ---------- Early access sign-up ----------
     With the backend connected, this is how real customers get in touch:
     the row goes to the signups table, which only staff can read. Without
     it, the sign-up is kept in this browser only and shown in Demo admin. */

  $("#signup-mode").textContent = backend.enabled
    ? "Your details are sent securely to the Roomiz team."
    : "Demo mode: sign-ups are saved only in this browser and sent nowhere.";
  $("#signup-mode").classList.toggle("live", backend.enabled);

  $("#signup-form").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form), note = $("#signup-note");
    const signup = {
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      school: String(data.get("school") || "").trim(),
      term: data.get("term"),
      interestedIn: data.get("interestedIn"),
      consent: data.get("consent") === "on",
      consentText: $("#consent-text").textContent.trim()
    };
    if (!signup.name) { note.textContent = "Please enter your name."; return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(signup.email)) { note.textContent = "Please enter a valid email."; return; }
    if (!signup.consent) { note.textContent = "Please tick the box so we're allowed to contact you."; return; }
    note.textContent = "";
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    let sent = false;
    if (backend.enabled) {
      try { await backend.signup(signup); sent = true; }
      catch (err) {
        console.warn("Roomiz backend:", err);
        note.textContent = "We couldn't reach the Roomiz server. Please try again in a minute.";
        button.disabled = false;
        return;
      }
    }
    // Only a name and a flag are kept locally; the email goes to the database only.
    state.signups.push({ name: signup.name, sent, when: new Date().toLocaleString() });
    save();
    form.reset();
    button.disabled = false;
    toast(sent ? "Thanks! You're on the Roomiz early-access list." : "Demo sign-up saved in this browser only. View it in Demo admin.");
  });

  if(state.profile)renderMatches();
})();