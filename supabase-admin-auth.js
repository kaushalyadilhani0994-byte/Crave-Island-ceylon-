/* CRAVE ISLAND CEYLON — real Supabase email OTP owner authentication.
 * No browser-only demo code grants access. Database RLS remains authoritative.
 */
(function () {
  "use strict";
  const $ = (selector, root=document) => root.querySelector(selector);
  const db = () => window.CIC_SUPABASE && window.CIC_SUPABASE.client;
  let handlingPendingOwnerSession = false;
  function status(message, bad=false) {
    const el=$("#cicOwnerAuthStatus");
    if(!el)return;
    el.textContent=message;
    el.hidden=false;
    el.style.cssText="margin-top:10px;padding:10px 12px;border-radius:9px;background:"+(bad?"#f8deda":"#f0e5d4")+";color:#2C1A14;font-size:12px;line-height:1.5";
  }
  async function recordDeniedOwnerAttempt(){
    const client=db();
    if(!client)return;
    try{await client.functions.invoke("owner-alert-notify",{body:{action:"log_denied_owner_access"}});}catch(_){}
  }
  const OWNER_EMAILS = ["kaushalyadilhani0994@gmail.com"];
  function isOwnerEmail(email) {
    return OWNER_EMAILS.includes(String(email||"").trim().toLowerCase());
  }
  const OTP_RESEND_WAIT_MS = 60000;
  function startOtpCooldown(button, until) {
    if (!button) return;
    const previous = Number(button.dataset.cicOtpTimer || 0);
    if (previous) window.clearInterval(previous);
    const tick = () => {
      const remaining = until - Date.now();
      if (remaining <= 0) {
        const timer = Number(button.dataset.cicOtpTimer || 0);
        if (timer) window.clearInterval(timer);
        delete button.dataset.cicOtpTimer;
        button.disabled = false;
        button.textContent = "Send secure sign-in email";
        try {
          const saved = Number(localStorage.getItem("cicOwnerOtpNextSendAt") || 0);
          if (saved <= Date.now()) localStorage.removeItem("cicOwnerOtpNextSendAt");
        } catch (_) {}
        return;
      }
      button.disabled = true;
      button.textContent = "Resend in " + Math.ceil(remaining / 1000) + "s";
    };
    tick();
    button.dataset.cicOtpTimer = String(window.setInterval(tick, 250));
  }
  // A small public entry point opens only the secure OTP gate; it never grants access.
  function syncOwnerAdminShortcut() {
    let shortcut = document.getElementById("cicOwnerAdminShortcut");
    // Keep the Admin entry off customer storefronts. The first owner sign-in
    // remains available through the existing five-tap brand trigger; after
    // successful OTP, the owner-device hint restores this shortcut on this device.
    let ownerDevice = false;
    try { ownerDevice = localStorage.getItem("cicOwnerDeviceHint") === "1"; } catch (_) {}
    if (!ownerDevice && !document.body.classList.contains("cic-owner-shortcuts-unified")) {
      if (shortcut) shortcut.remove();
      return;
    }
    if (shortcut) return;
    shortcut = document.createElement("button");
    shortcut.type = "button";
    shortcut.id = "cicOwnerAdminShortcut";
    shortcut.className = "cic-owner-admin-float";
    shortcut.setAttribute("aria-label", "Open secure CRAVE owner Admin sign-in");
    shortcut.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 19 6v5c0 4.7-2.8 8-7 10-4.2-2-7-5.3-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg><span>Admin</span>';
    shortcut.addEventListener("click", function (event) {
      if (shortcut.dataset.dragged === "1") { event.preventDefault(); event.stopPropagation(); shortcut.dataset.dragged = "0"; return; }
      if (typeof window.openAdminAccess === "function") window.openAdminAccess();
    });
    // Owner can move the floating Admin shortcut anywhere on the screen.
    try {
      const saved = JSON.parse(localStorage.getItem("cicOwnerAdminFloatPosition") || "null");
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        shortcut.style.left = Math.max(4, Math.min(window.innerWidth - 90, saved.left)) + "px";
        shortcut.style.top = Math.max(4, Math.min(window.innerHeight - 52, saved.top)) + "px";
        shortcut.style.right = "auto"; shortcut.style.bottom = "auto";
      }
    } catch (_) {}
    let drag = null;
    shortcut.addEventListener("pointerdown", function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      const rect = shortcut.getBoundingClientRect();
      drag = {x:event.clientX,y:event.clientY,left:rect.left,top:rect.top,moved:false};
      shortcut.setPointerCapture && shortcut.setPointerCapture(event.pointerId);
    });
    shortcut.addEventListener("pointermove", function (event) {
      if (!drag) return;
      const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<7) return;
      drag.moved=true; shortcut.dataset.dragged="1";
      const left=Math.max(4,Math.min(window.innerWidth-shortcut.offsetWidth-4,drag.left+dx));
      const top=Math.max(4,Math.min(window.innerHeight-shortcut.offsetHeight-4,drag.top+dy));
      shortcut.style.left=left+"px"; shortcut.style.top=top+"px";
      shortcut.style.right="auto"; shortcut.style.bottom="auto";
    });
    function finishDrag() {
      if (!drag) return;
      if (drag.moved) {
        const rect=shortcut.getBoundingClientRect();
        try { localStorage.setItem("cicOwnerAdminFloatPosition",JSON.stringify({left:rect.left,top:rect.top})); } catch (_) {}
      }
      drag=null;
    }
    shortcut.addEventListener("pointerup",finishDrag);
    shortcut.addEventListener("pointercancel",finishDrag);
    document.body.appendChild(shortcut);
  }
  function setOwnerNavVisible(visible) {
    // This class is the verified-session gate used by the original V18 Control Room.
    // It must never alter the storefront navigation or inject an Admin nav item.
    document.body.classList.toggle("cic-owner-shortcuts-unified", visible === true);
    // Expose the owner-only top business shortcuts only after approved OTP.
    // QR stays in the customer's bottom navigation; Admin stays as a movable float.
    document.querySelectorAll("[data-cic-owner-utility]").forEach(button => {
      button.hidden = visible !== true;
      button.setAttribute("aria-hidden", visible === true ? "false" : "true");
    });
    const legacyEntry = document.getElementById("cicOwnerAdminNavEntry");
    if (legacyEntry) legacyEntry.remove();
    syncOwnerAdminShortcut();
  }
  function installOwnerShortcutStyle() {
    if (document.getElementById("cic-owner-admin-float-style")) return;
    const style = document.createElement("style");
    style.id = "cic-owner-admin-float-style";
    style.textContent = ".cic-owner-admin-float{position:fixed;right:max(10px,env(safe-area-inset-right,0px));bottom:calc(104px + env(safe-area-inset-bottom,0px));z-index:140;display:flex;align-items:center;gap:7px;padding:10px 13px;border:1px solid #d4af37;border-radius:999px;background:#2c1a14;color:#fff8e7;box-shadow:0 6px 22px #0004;font:700 11px system-ui;letter-spacing:.2px;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}.cic-owner-admin-float svg{flex:0 0 auto}.cic-owner-admin-float:focus-visible{outline:3px solid #d4af37;outline-offset:3px}@media(min-width:700px){.cic-owner-admin-float{right:max(calc((100vw - 620px)/2 + 12px),12px);bottom:110px}}";
    document.head.appendChild(style);
  }
  async function isApprovedOwner(user) {
    const client=db(); if(!client||!user)return false;
    if(!isOwnerEmail(user.email))return false;
    const {data,error}=await client.from("staff_profiles").select("role,approved").eq("id",user.id).maybeSingle();
    return !error&&!!data&&data.role==="owner"&&data.approved===true;
  }
  function install() {
    installOwnerShortcutStyle();
    // The public bottom-bar QR is the shop promotion QR. Intercept the legacy
    // qrModal action so this entry no longer opens the old QR destination.
    if(!document.documentElement.dataset.cicShopQrNavBound){
      document.documentElement.dataset.cicShopQrNavBound="1";
      document.addEventListener("click",function(event){
        const qrEntry=event.target&&event.target.closest?event.target.closest(".bottom .nav-qr-passport"):null;
        if(!qrEntry)return;
        event.preventDefault();
        event.stopPropagation();
        if(typeof event.stopImmediatePropagation==="function")event.stopImmediatePropagation();
        window.location.assign("/shop-qr.html");
      },true);
    }
    const modal=$("#adminAccessModal"), email=$("#adminEmail"), otp=$("#adminOtp");
    // Do not inject CSS or restructure the customer's bottom navigation.
    const actions=modal&&$(".login-actions",modal);
    if(!modal||!email||!otp||!actions||modal.dataset.cicRealOtp==="true")return;
    modal.dataset.cicRealOtp="true";
    // The OTP screen is an authentication gate, not a role dashboard.
    // Remove role previews, permission labels and the local-only invite form
    // from this modal. The verified owner enters the original Control Room
    // after Supabase Auth + staff_profiles approval succeed.
    [".role-grid-v9", "#roleWorkspace", "#permissionList", ".invite-box", ".access-note"].forEach(selector=>{
      const node=$(selector,modal);
      if(node)node.remove();
    });
    const intro=$(".muted-note",modal);
    if(intro)intro.textContent="Sign in with the approved Main Admin email. Request the secure email, then enter its 6-digit code. The original Control Room opens only after Supabase verifies your account and owner approval.";
    email.placeholder="Approved owner email";
    email.autocomplete="email";
    otp.type="text"; otp.inputMode="numeric"; otp.maxLength=6; otp.pattern="[0-9]{6}"; otp.autocomplete="one-time-code"; otp.placeholder="Enter code if the email contains one";
    const label=$('label[for="adminOtp"]',modal); if(label)label.textContent="6-digit one-time code";
    const buttons=actions.querySelectorAll("button");
    if(buttons[0]){buttons[0].textContent="Send secure sign-in email";buttons[0].type="button";buttons[0].onclick=sendCode;}
    if(buttons[1]){buttons[1].textContent="Verify code & open Admin";buttons[1].type="button";buttons[1].onclick=verifyCode;}
    if(!$("#cicOwnerAuthStatus",modal)){
      const s=document.createElement("div");s.id="cicOwnerAuthStatus";s.hidden=true;s.setAttribute("role","status");s.setAttribute("aria-live","polite");actions.insertAdjacentElement("afterend",s);
    }
    modal.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.target===email||e.target===otp)){e.preventDefault();e.target===email?sendCode():verifyCode();}});
  }
  function selectedAdminRole(){
    const active=document.querySelector("#adminAccessModal .role-card-v9.active");
    const id=active&&active.id||"role-v9-owner";
    return id.replace(/^role-v9-/,"").replace(/^role-/,"")||"owner";
  }
  function requireOwnerRoleForCurrentOtp(){
    const role=selectedAdminRole();
    if(role==="owner")return true;
    const labels={supervisor:"Supervisor",staff:"Staff",media:"Media",accounts:"Accounts"};
    status((labels[role]||"This")+" role's separate secure sign-in and workspace are not enabled yet. Select Main Admin only if you are the approved owner. Choosing a role never grants access.",true);
    return false;
  }
  async function sendCode() {
    if(!requireOwnerRoleForCurrentOtp())return;
    const client=db(), email=($("#adminEmail")?.value||"").trim().toLowerCase();
    if(!client)return status("Supabase is still connecting. Please wait and try again.",true);
    if(!isOwnerEmail(email))return status("This email is not on the owner's allowed email list.",true);
    const btn=$(".login-actions button");
    let savedUntil=0;
    try{savedUntil=Number(localStorage.getItem("cicOwnerOtpNextSendAt")||0);}catch(_){}
    if(savedUntil>Date.now()){
      startOtpCooldown(btn,savedUntil);
      status("Please wait "+Math.ceil((savedUntil-Date.now())/1000)+" seconds before requesting another sign-in email.");
      return;
    }
    if(btn&&btn.disabled)return;
    if(btn){btn.disabled=true;btn.textContent="Sending…";}
    let cooldownUntil=0;
    try{
      const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:window.location.origin+window.location.pathname}});
      if(error){
        const detail=[error.code,error.message].filter(Boolean).join(": ").replace(/[\\r\\n]+/g," ").slice(0,220);
        console.warn("[CRAVE owner sign-in] OTP request rejected", {code:error.code||null,status:error.status||null});
        if(error.code==="over_email_send_rate_limit"||error.status===429){
          cooldownUntil=Date.now()+OTP_RESEND_WAIT_MS;
          try{localStorage.setItem("cicOwnerOtpNextSendAt",String(cooldownUntil));}catch(_){}
          status("Supabase is protecting this email from repeated requests. Please wait 60 seconds before trying again.",true);
        }else{
          status("Supabase could not send the owner sign-in email"+(detail?" ("+detail+")":".")+" Check the exact approved owner email, email rate limit, and Auth SMTP/Resend delivery settings. No login code was issued.",true);
        }
      }else{
        cooldownUntil=Date.now()+OTP_RESEND_WAIT_MS;
        try{localStorage.setItem("cicOwnerOtpNextSendAt",String(cooldownUntil));}catch(_){}
        status("Supabase accepted the owner sign-in email request. Check Inbox, Spam, Promotions and All Mail. Wait 60 seconds before requesting another code. If no message arrives within 2 minutes, do not keep resending; check Auth email delivery. Owner approval is still required.");
      }
    }catch(e){
      console.warn("[CRAVE owner sign-in] OTP request connection failure", {name:e&&e.name||"Error"});
      status("Could not reach Supabase Auth to request the owner email. Check the connection and try again.",true);
    }
    finally{
      if(btn){
        if(cooldownUntil>Date.now())startOtpCooldown(btn,cooldownUntil);
        else{btn.disabled=false;btn.textContent="Send secure sign-in email";}
      }
    }
  }
  async function verifyCode() {
    if(!requireOwnerRoleForCurrentOtp())return;
    const client=db(), email=($("#adminEmail")?.value||"").trim().toLowerCase(), token=($("#adminOtp")?.value||"").trim();
    if(!client)return status("Supabase is still connecting. Please wait and try again.",true);
    if(!isOwnerEmail(email))return status("This email is not on the owner's allowed email list.",true);
    if(!/^\d{6}$/.test(token))return status("Enter the 6-digit code if your email contains one. If the email contains a sign-in link instead, tap that link and return to this app; the app will verify the owner account.",true);
    const btn=$(".login-actions button:nth-child(2)");
    if(btn){btn.disabled=true;btn.textContent="Verifying…";}
    try{localStorage.removeItem("cicOwnerSignInPending");}catch(_){}
    try{
      const {data,error}=await client.auth.verifyOtp({email,token,type:"email"});
      if(error||!data.user){status("The code could not be verified. Check it or request a fresh sign-in email.",true);return;}
      try{localStorage.removeItem("cicOwnerSignInPending");}catch(_){}
      if(!(await isApprovedOwner(data.user))){
        await recordDeniedOwnerAttempt();
        await client.auth.signOut();
        status("This email is allowed for owner setup, but its Supabase owner profile is not yet approved. Complete the owner-profile approval before opening Admin.",true);
        return;
      }
      try{localStorage.removeItem("cicOwnerSignInPending");localStorage.setItem("cicOwnerDeviceHint","1");sessionStorage.setItem("cicOwnerOtpVerified","1");}catch(_){}
      status("Owner verified. Opening the original CRAVE Control Room…");
      setOwnerNavVisible(true);
      if(typeof window.closeModal==="function")window.closeModal("adminAccessModal");
      else {const m=$("#adminAccessModal");if(m)m.style.display="none";}
      openOriginalControlRoom();
    }catch(e){status("Could not verify the code because of a connection error.",true);}
    finally{if(btn){btn.disabled=false;btn.textContent="Verify code & open Admin";}}
  }
  function installUnifiedLiveTools(){
    const control=document.getElementById("controlRoomModal");
    if(!control)return;
    // Installing live-tool buttons must never grant owner access. The verified
    // OTP flow alone may add cic-owner-shortcuts-unified to the document body.

    // Keep the original V18 Control Room as the only Admin layout.
    // Remove the duplicate standalone Live Owner Tools panel and place each
    // real owner-tool launcher inside its matching original category.
    const duplicate=document.getElementById("cicOwnerToolsHub");
    if(duplicate)duplicate.remove();
    const oldStyle=document.getElementById("cic-owner-tools-hub-style");
    if(oldStyle)oldStyle.remove();

    const styleId="cic-live-node-actions-style";
    if(!document.getElementById(styleId)){
      const style=document.createElement("style");
      style.id=styleId;
      style.textContent="#controlRoomModal .cic-live-node-action{display:inline-flex;align-items:center;justify-content:center;margin:9px 8px 2px 0;padding:9px 13px;min-height:38px;border:1px solid #d4af37;border-radius:9px;background:#2c1a14;color:#fff8e7;font:700 12px system-ui;cursor:pointer}#controlRoomModal .cic-live-node-action:focus-visible{outline:3px solid #d4af37;outline-offset:2px}#controlRoomModal .cic-live-node-status{display:block;min-height:14px;margin-top:5px;font:11px system-ui;color:#66564d}";
      document.head.appendChild(style);
    }

    const definitions=[
      {key:"catalogue",title:"Catalogue & Products",label:"Open live Catalogue & Stock",selectors:["#cicOwnerCatalogueButton"]},
      {key:"orders",title:"Orders & Customers",label:"Open live Orders & Fulfilment",selectors:["#cicOwnerOrdersButton"]},
      {key:"passports",title:"Certificates & QR",label:"Open live QR Product Passports",selectors:["#cicPassportButton"]},
      {key:"settings",title:"Store Settings",label:"Open live Store Settings & Delivery",selectors:[]},
      {key:"media",title:"Media & Social",label:"Open owner Social Draft Desk (local preview only)",selectors:[]},
      {key:"reviews",title:"Reviews & Customer Feedback",label:"Open live Customer Reviews",selectors:[]},
      {key:"finance",title:"Invoices, Payments & Bank Transfer",label:"Open live Invoices & Manual Payments",selectors:[]},
      {key:"team",title:"Team & Roles",label:"Open secure Team Access",selectors:[]},
      {key:"alerts",title:"Security & Audit",label:"Open live Owner Alerts",selectors:["#cicOwnerAlertsButton","#cicOwnerAlertButton","#cicAlertsButton"],textMatch:/owner\s*alerts/i}
    ];

    window.cicOpenOwnerModule=function(kind,tab){
      // The V18 top tabs are shortcuts into the same live owner tools used by
      // the matching category cards; never route them into local demo editors.
      if(tab){
        const nav=tab.closest(".admin-tabs");
        if(nav)nav.querySelectorAll("button").forEach(button=>button.classList.toggle("active",button===tab));
      }
      const action=control.querySelector('[data-cic-live-node="'+kind+'"]');
      if(action){action.click();return;}
      status("This owner tool is not ready yet. Please use the matching section below.",true);
    };
    definitions.forEach(def=>{
      const node=Array.from(control.querySelectorAll("details.admin-node")).find(item=>
        (item.querySelector("summary")?.textContent||"").trim().toLowerCase()===def.title.toLowerCase()
      );
      if(!node)return;
      const body=node.querySelector(".node-body");
      if(!body)return;
      // The old local/demo launchers in these four sections must not compete
      // with the real Supabase-backed owner tools.
      const preview=body.querySelector(".node-open");
      if(preview){preview.hidden=true;preview.style.setProperty("display","none","important");}
      if(def.key==="media"){
        body.querySelectorAll(".gold-outline").forEach(el=>{el.hidden=true;el.style.setProperty("display","none","important");});
      }
      let action=body.querySelector('[data-cic-live-node="'+def.key+'"]');
      if(!action){
        action=document.createElement("button");
        action.type="button";
        action.className="cic-live-node-action";
        action.dataset.cicLiveNode=def.key;
        action.textContent=def.label;
        body.appendChild(action);
      }
      let status=body.querySelector('[data-cic-live-status="'+def.key+'"]');
      if(!status){
        status=document.createElement("span");
        status.className="cic-live-node-status";
        status.dataset.cicLiveStatus=def.key;
        status.setAttribute("role","status");
        status.setAttribute("aria-live","polite");
        action.insertAdjacentElement("afterend",status);
      }
    });

    if(!control.dataset.cicLiveNodeHandler){
      control.dataset.cicLiveNodeHandler="1";
      control.addEventListener("click",function(event){
        const action=event.target.closest("[data-cic-live-node]");
        if(!action)return;
        const kind=action.dataset.cicLiveNode;
        const def=definitions.find(item=>item.key===kind);
        if(!def)return;
        const status=control.querySelector('[data-cic-live-status="'+kind+'"]');
        if(!document.body.classList.contains("cic-owner-shortcuts-unified"))return;
        if(kind==="media"||kind==="reviews"||kind==="finance"||kind==="settings"){
          if(typeof window.cicOpenBusinessOps==="function"){
            window.cicOpenBusinessOps(kind).then(ok=>{
              if(status)status.textContent=ok?(kind==="media"?"Opened the live owner Media Library. Social publishing still requires channel connection.":kind==="reviews"?"Opened live Customer Reviews moderation.":kind==="finance"?"Opened live invoices and manual payment reconciliation.":"Opened live Store Settings and delivery configuration."):"Owner verification is required.";
            }).catch(()=>{if(status)status.textContent="Could not open the live business workspace. Close and reopen Admin."});
          }else if(status)status.textContent="Live Business Operations is still loading. Close and reopen Admin in a moment.";
          return;
        }
        if(kind==="team"){
          openOwnerTeamPanel();
          if(status)status.textContent="Opened secure Team Access. Owner approval is checked again before team data is shown.";
          return;
        }
        if(kind==="alerts"){
          openOwnerAlertsPanel();
          if(status)status.textContent="Opened live Owner Alerts. Owner approval is checked again before alerts are shown.";
          return;
        }
        let target=null;
        for(const selector of def.selectors){target=document.querySelector(selector);if(target)break;}
        if(!target&&def.textMatch){
          target=Array.from(document.querySelectorAll("button")).find(el=>!el.hasAttribute("data-cic-live-node")&&def.textMatch.test(el.textContent||""));
        }
        if(target){
          target.click();
          if(status)status.textContent="Live owner tool opened.";
        }else if(status){
          status.textContent="This live tool is still loading. Close and reopen Admin, then try again.";
        }
      });
    }

    // Owner modules mount asynchronously. Re-run the small, idempotent
    // placement routine when their launch buttons appear.
    const relocate=()=>{
      definitions.forEach(def=>{
        for(const selector of def.selectors){
          const button=document.querySelector(selector);
          if(button){
            button.hidden=true;
            button.style.setProperty("display","none","important");
            button.setAttribute("aria-hidden","true");
          }
        }
        if(def.textMatch){
          const button=Array.from(document.querySelectorAll("button")).find(el=>def.textMatch.test(el.textContent||"")&&!control.contains(el));
          if(button){button.hidden=true;button.style.setProperty("display","none","important");button.setAttribute("aria-hidden","true");}
        }
      });
    };
    relocate();
    if(!window.__cicOwnerToolsObserver){
      window.__cicOwnerToolsObserver=new MutationObserver(()=>{
        relocate();
        if(control.classList.contains("open")||control.style.display==="flex"){
          definitions.forEach(def=>{
            const node=Array.from(control.querySelectorAll("details.admin-node")).find(item=>(item.querySelector("summary")?.textContent||"").trim().toLowerCase()===def.title.toLowerCase());
            const body=node&&node.querySelector(".node-body");
            if(body&&!body.querySelector('[data-cic-live-node="'+def.key+'"]')){
              const action=document.createElement("button");
              action.type="button";action.className="cic-live-node-action";action.dataset.cicLiveNode=def.key;action.textContent=def.label;body.appendChild(action);
              const status=document.createElement("span");status.className="cic-live-node-status";status.dataset.cicLiveStatus=def.key;status.setAttribute("role","status");status.setAttribute("aria-live","polite");action.insertAdjacentElement("afterend",status);
              const preview=body.querySelector(".node-open");if(preview){preview.hidden=true;preview.style.setProperty("display","none","important");}
              if(def.key==="media")body.querySelectorAll(".gold-outline").forEach(el=>{el.hidden=true;el.style.setProperty("display","none","important");});
            }
          });
        }
      });
      window.__cicOwnerToolsObserver.observe(document.body,{childList:true,subtree:true});
    }
  }
  async function openOriginalControlRoom(){
    // Preserve the original V18 Control Room as the main owner workspace.
    // Verify the current server-side owner session immediately before opening it.
    const client=db();
    if(!client){setOwnerNavVisible(false);status("Owner verification is unavailable. Please sign in again.",true);return;}
    try{
      const {data,error}=await client.auth.getUser();
      if(error||!data||!data.user||!(await isApprovedOwner(data.user))){
        setOwnerNavVisible(false);
        status("Owner access denied. Sign in with an approved owner account.",true);
        return;
      }
    }catch(_){setOwnerNavVisible(false);status("Owner verification failed. Please sign in again.",true);return;}
    const extra=document.getElementById("cicOwnerDashboard");
    if(extra)extra.remove();
    setOwnerNavVisible(true);
    if(typeof window.closeModal==="function")window.closeModal("adminAccessModal");
    if(typeof window.openModal==="function")window.openModal("controlRoomModal");
    else{
      const control=document.getElementById("controlRoomModal");
      if(control){control.classList.add("open");control.style.display="flex";}
    }
    if(typeof window.showAdminView==="function")window.showAdminView("overview");
    // Mount the existing live modules inside the original Control Room without
    // replacing its original categories, tabs, cards, or navigation.
    installUnifiedLiveTools();
  }
  function addOwnerMenuReturnButton(dashboard){
    const control=document.getElementById("controlRoomModal");
    const head=control&&control.querySelector(".sheet-head");
    if(!control||!head||document.getElementById("cicReturnOwnerMenu"))return;
    const button=document.createElement("button");
    button.id="cicReturnOwnerMenu";
    button.type="button";
    button.textContent="← Admin menu";
    button.setAttribute("aria-label","Return to the owner Admin menu");
    button.style.cssText="border:1px solid #d4af37;border-radius:9px;padding:8px 10px;background:#fff8e7;color:#2c1a14;font-weight:700;margin-right:8px;min-height:40px";
    const close=head.querySelector(".close");
    if(close)head.insertBefore(button,close);else head.appendChild(button);
    button.addEventListener("click",function(){
      if(typeof window.closeModal==="function")window.closeModal("controlRoomModal");
      else{control.classList.remove("open");control.style.display="none";}
      dashboard.style.display="block";
      dashboard.scrollTop=0;
    });
  }
  async function openOwnerAlertsPanel(){
    const client=db();
    if(!client)return;
    try{const {data,error}=await client.auth.getUser();if(error||!data||!data.user||!(await isApprovedOwner(data.user))){status("Owner verification failed. Alerts were not opened.",true);return;}}
    catch(_){status("Could not verify owner access. Alerts were not opened.",true);return;}
    let panel=document.getElementById("cicOwnerAlertsPanel");
    if(!panel){
      const style=document.createElement("style");style.id="cicOwnerAlertsPanelStyle";
      style.textContent=`#cicOwnerAlertsPanel{position:fixed;inset:0;z-index:10004;background:#160f0de8;display:none;overflow:auto;padding:12px;box-sizing:border-box}#cicOwnerAlertsPanel .cic-alert-sheet{box-sizing:border-box;width:min(820px,100%);margin:12px auto;background:#fff8e7;color:#2c1a14;border:1px solid #d4af37;border-radius:16px;padding:16px;font:14px system-ui;box-shadow:0 15px 45px #0005}#cicOwnerAlertsPanel h2{font:400 25px Georgia,serif;margin:0 0 5px}#cicOwnerAlertsPanel .cic-alert-muted{font-size:12px;color:#67564b;line-height:1.5}#cicOwnerAlertsPanel .cic-alert-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}#cicOwnerAlertsPanel button{border:1px solid #d4af37;border-radius:9px;background:#2c1a14;color:#fff8e7;padding:9px 12px;font-weight:650;min-height:40px}#cicOwnerAlertsPanel .cic-alert-item{border:1px solid #e1d2bc;border-left:4px solid #c08a42;border-radius:11px;padding:12px;margin:9px 0;background:#fff}#cicOwnerAlertsPanel .cic-alert-item.critical{border-left-color:#b42318}#cicOwnerAlertsPanel .cic-alert-head{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}#cicOwnerAlertsPanel .cic-alert-severity{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.04em}#cicOwnerAlertsPanel .cic-alert-message{font-size:12px;line-height:1.5;color:#59483e;margin-top:7px;white-space:pre-wrap}#cicOwnerAlertsPanel .cic-alert-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#b42318;margin-right:6px;vertical-align:middle}#cicOwnerAlertsPanel .cic-alert-count{display:inline-flex;min-width:19px;height:19px;align-items:center;justify-content:center;border-radius:99px;background:#b42318;color:white;font:700 10px system-ui;margin-left:6px;padding:0 5px}@media(max-width:420px){#cicOwnerAlertsPanel{padding:5px}#cicOwnerAlertsPanel .cic-alert-sheet{padding:12px;margin:5px auto}}`;
      document.head.appendChild(style);
      panel=document.createElement("div");panel.id="cicOwnerAlertsPanel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Owner alerts");
      panel.innerHTML='<section class="cic-alert-sheet"><header class="cic-alert-head"><div><h2>Owner Alerts</h2><div class="cic-alert-muted">Live order, stock, expiry and security alerts · owner-only view.</div></div><button type="button" id="cicAlertsBack">← Admin menu</button></header><div class="cic-alert-actions"><button type="button" id="cicAlertsRefresh">Refresh alerts</button></div><div id="cicAlertsList" aria-live="polite" class="cic-alert-muted">Loading alerts…</div></section>';
      document.body.appendChild(panel);
      const back=()=>{panel.style.display="none";const dashboard=document.getElementById("cicOwnerDashboard");if(history.state&&history.state.cicOwnerDashboard)history.back();else if(dashboard){dashboard.style.display="block";dashboard.scrollTop=0;}};
      panel.addEventListener("click",event=>{if(event.target===panel)back();});
      document.getElementById("cicAlertsBack").addEventListener("click",back);
      document.getElementById("cicAlertsRefresh").addEventListener("click",loadOwnerAlerts);
    }
    panel.style.display="block";
    await loadOwnerAlerts();
  }
  async function refreshOwnerAlertCount(){
    const client=db(),badge=document.getElementById("cicOwnerAlertCount");
    if(!client||!badge)return;
    try{
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError||!auth||!auth.user||!(await isApprovedOwner(auth.user))){badge.hidden=true;return;}
      const {count,error}=await client.from("admin_alerts").select("id",{count:"exact",head:true}).eq("status","open");
      if(error){badge.hidden=true;return;}
      badge.textContent=String(count||0);badge.hidden=!count;
    }catch(_){badge.hidden=true;}
  }
  async function loadOwnerAlerts(){
    const panel=document.getElementById("cicOwnerAlertsPanel"),list=document.getElementById("cicAlertsList"),client=db();
    if(!panel||!list||!client)return;
    list.textContent="Loading open owner alerts…";
    try{
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError||!auth||!auth.user||!(await isApprovedOwner(auth.user))){panel.style.display="none";list.textContent="Owner access verification failed.";return;}
      const {data,error}=await client.from("admin_alerts").select("id,alert_type,severity,title,message,entity_type,entity_id,status,created_at").eq("status","open").order("created_at",{ascending:false}).limit(100);
      if(error||!Array.isArray(data)){list.textContent="Alerts could not be loaded. Check the owner-only alerts policy and try again.";return;}
      const badge=document.getElementById("cicOwnerAlertCount");
      if(badge){badge.textContent=String(data.length);badge.hidden=data.length===0;}
      const card=document.querySelector("#cicOwnerDashboard [data-alerts-open]");
      if(card)card.setAttribute("aria-label",data.length+" open owner alerts");
      if(!data.length){list.textContent="No open alerts. Your current alert queue is clear.";return;}
      list.innerHTML=data.map(alert=>{
        const critical=alert.severity==="critical";
        return '<article class="cic-alert-item '+(critical?"critical":"")+'"><div class="cic-alert-head"><strong>'+(critical?'<span class="cic-alert-dot" aria-hidden="true"></span>':"")+cicTeamEscape(alert.title)+'</strong><span class="cic-alert-severity">'+cicTeamEscape(alert.severity||"info")+'</span></div><div class="cic-alert-message">'+cicTeamEscape(alert.message)+'</div><div class="cic-alert-muted">'+cicTeamEscape(alert.alert_type||"alert")+' · '+cicTeamEscape(alert.created_at?new Date(alert.created_at).toLocaleString("en-LK",{timeZone:"Asia/Colombo"}):"")+'</div></article>';
      }).join("");
    }catch(_){list.textContent="A connection error prevented alerts from loading.";}
  }
  function cicTeamEscape(value){
    return String(value==null?"":value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }
  async function openOwnerTeamPanel(){
    const client=db();
    if(!client)return;
    try{
      const {data,error}=await client.auth.getUser();
      if(error||!data||!data.user||!(await isApprovedOwner(data.user))){
        status("Owner verification failed. Team information was not opened.",true);
        return;
      }
    }catch(_){status("Could not verify owner access. Team information was not opened.",true);return;}
    let panel=document.getElementById("cicOwnerTeamPanel");
    if(!panel){
      const style=document.createElement("style");
      style.id="cicOwnerTeamPanelStyle";
      style.textContent=`#cicOwnerTeamPanel{position:fixed;inset:0;z-index:10003;background:#160f0de8;display:none;overflow:auto;padding:12px;box-sizing:border-box}#cicOwnerTeamPanel .cic-team-sheet{box-sizing:border-box;width:min(820px,100%);margin:12px auto;background:#fff8e7;color:#2c1a14;border:1px solid #d4af37;border-radius:16px;padding:16px;font:14px system-ui;box-shadow:0 15px 45px #0005}#cicOwnerTeamPanel h2{font:400 25px Georgia,serif;margin:0 0 5px}#cicOwnerTeamPanel .cic-team-muted{font-size:12px;color:#67564b;line-height:1.5}#cicOwnerTeamPanel .cic-team-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}#cicOwnerTeamPanel button{border:1px solid #d4af37;border-radius:9px;background:#2c1a14;color:#fff8e7;padding:9px 12px;font-weight:650;min-height:40px}#cicOwnerTeamPanel .cic-team-member{border:1px solid #e1d2bc;border-radius:11px;padding:12px;margin:9px 0;background:#fff}#cicOwnerTeamPanel .cic-team-member-head{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}#cicOwnerTeamPanel .cic-team-role{font-size:11px;font-weight:750;letter-spacing:.04em;text-transform:uppercase;color:#6b4d31}#cicOwnerTeamPanel .cic-team-state{font-size:11px;border-radius:99px;padding:3px 8px;background:#eee4d5}#cicOwnerTeamPanel .cic-team-perms{display:flex;gap:5px;flex-wrap:wrap;margin-top:9px}#cicOwnerTeamPanel .cic-team-perms span{font-size:10px;border:1px solid #dfd0bb;border-radius:99px;padding:4px 7px;color:#58483e}#cicOwnerTeamPanel .cic-team-warning{padding:11px;border-radius:10px;background:#f4ead9;color:#5a3b22;font-size:12px;line-height:1.5;margin-top:12px}#cicOwnerTeamPanel .cic-team-invite{border:1px solid #e1d2bc;border-radius:12px;padding:12px;margin:14px 0;background:#fff}#cicOwnerTeamPanel .cic-team-invite h3{margin:0 0 9px;font:400 19px Georgia,serif}#cicOwnerTeamPanel .cic-team-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}#cicOwnerTeamPanel .cic-team-form-grid label{display:block;font-size:11px;font-weight:700;color:#58483e}#cicOwnerTeamPanel input,#cicOwnerTeamPanel select{box-sizing:border-box;width:100%;min-height:40px;margin-top:4px;padding:8px;border:1px solid #d6c7b5;border-radius:8px;background:#fff;color:#2c1a14;font:14px system-ui}#cicOwnerTeamPanel .cic-team-form-grid button{align-self:end}#cicOwnerTeamPanel .cic-team-member-controls{display:grid;grid-template-columns:1fr 1fr auto;align-items:end;gap:8px;margin-top:10px;padding-top:9px;border-top:1px solid #eee4d5}#cicOwnerTeamPanel .cic-team-member-controls label{font-size:11px;font-weight:700;color:#58483e}#cicOwnerTeamPanel .cic-team-member-controls button{white-space:nowrap}@media(max-width:520px){#cicOwnerTeamPanel .cic-team-form-grid{grid-template-columns:1fr}#cicOwnerTeamPanel .cic-team-member-controls{grid-template-columns:1fr 1fr}#cicOwnerTeamPanel .cic-team-member-controls button{grid-column:1/-1}}@media(max-width:420px){#cicOwnerTeamPanel{padding:5px}#cicOwnerTeamPanel .cic-team-sheet{padding:12px;margin:5px auto}}`;
      document.head.appendChild(style);
      panel=document.createElement("div");
      panel.id="cicOwnerTeamPanel";
      panel.setAttribute("role","dialog");
      panel.setAttribute("aria-modal","true");
      panel.setAttribute("aria-label","CRAVE team access overview");
      panel.innerHTML='<section class="cic-team-sheet"><header class="cic-team-member-head"><div><h2>Team Access</h2><div class="cic-team-muted">Private owner view · invite staff, assign role-based access and approve accounts.</div></div><button type="button" id="cicTeamClose">← Admin menu</button></header><form id="cicTeamInviteForm" class="cic-team-invite"><h3>Invite a team member</h3><div class="cic-team-form-grid"><label>Email address<input id="cicTeamInviteEmail" type="email" maxlength="254" autocomplete="email" required></label><label>Display name<input id="cicTeamInviteName" maxlength="100" autocomplete="name"></label><label>Role<select id="cicTeamInviteRole"><option value="supervisor">Supervisor</option><option value="staff" selected>Staff</option><option value="media">Media</option><option value="accounts">Accounts</option></select></label><button type="submit" id="cicTeamInviteSubmit">Send secure invitation</button></div><div class="cic-team-muted">Invited accounts start pending and cannot use staff tools until you approve them.</div></form><div class="cic-team-actions"><button type="button" id="cicTeamRefresh">Refresh team list</button></div><div id="cicTeamStatus" class="cic-team-muted" role="status" aria-live="polite"></div><div id="cicTeamList" aria-live="polite" class="cic-team-muted">Loading team records…</div><div class="cic-team-warning">Role presets apply the minimum module permissions shown for each job. Accounts access does not include raw customer order records. The Main Admin / Owner account cannot be edited or removed from this panel.</div></section>';
      document.body.appendChild(panel);
      const returnToAdmin=()=>{panel.style.display="none";const dashboard=document.getElementById("cicOwnerDashboard");if(history.state&&history.state.cicOwnerDashboard)history.back();else if(dashboard){dashboard.style.display="block";dashboard.scrollTop=0;}};
      panel.addEventListener("click",event=>{if(event.target===panel)returnToAdmin();});
      document.getElementById("cicTeamClose").addEventListener("click",returnToAdmin);
      document.getElementById("cicTeamRefresh").addEventListener("click",loadOwnerTeamList);
      document.getElementById("cicTeamInviteForm").addEventListener("submit",async event=>{
        event.preventDefault();
        const email=document.getElementById("cicTeamInviteEmail").value.trim().toLowerCase();
        const displayName=document.getElementById("cicTeamInviteName").value.trim();
        const role=document.getElementById("cicTeamInviteRole").value;
        const submit=document.getElementById("cicTeamInviteSubmit");
        const note=document.getElementById("cicTeamStatus");
        const {data:auth,error:authError}=await client.auth.getUser();
        if(authError||!auth||!auth.user||!(await isApprovedOwner(auth.user))){note.textContent="Owner verification failed. Invitation was not sent.";return;}
        submit.disabled=true;submit.textContent="Sending invitation…";note.textContent="Checking owner access and sending invitation…";
        try{
          const {data,error}=await client.functions.invoke("owner-invite-team-member",{body:{email,display_name:displayName,role}});
          if(error||!data||data.ok!==true)throw new Error(data&&data.error?data.error:(error&&error.message)||"Invitation could not be sent.");
          document.getElementById("cicTeamInviteForm").reset();
          note.textContent="Invitation sent to "+email+". The account is pending until you approve it after sign-in.";
          await loadOwnerTeamList();
        }catch(error){note.textContent="Invitation failed: "+String(error&&error.message||"Please try again.").slice(0,180);}
        finally{submit.disabled=false;submit.textContent="Send secure invitation";}
      });
    }
    panel.style.display="block";
    await loadOwnerTeamList();
  }
  function permissionsForTeamRole(role){
    const presets={
      supervisor:{catalogue:["read","create","update"],inventory:["read","update"],orders:["read","update"],dispatch:["read","update"],reports:["read"],tasks:["read","create","update"]},
      staff:{catalogue:["read"],inventory:["read"],tasks:["read","update"]},
      media:{media:["read","create","update"],certificates:["read"],reports:["read"]},
      accounts:{accounts:["read","create","update","export"],invoices:["read","create","update"],payments:["read","create","update"],reports:["read","export"]},
      star_club:{star_club:["read","create","update"],loyalty:["read","create","update"],scratch_cards:["read","create","update"],reports:["read"]}
    };
    return presets[role]||presets.staff;
  }
  async function loadOwnerTeamList(){
    const panel=document.getElementById("cicOwnerTeamPanel");
    const list=document.getElementById("cicTeamList");
    const client=db();
    if(!panel||!list||!client)return;
    list.textContent="Loading approved team records…";
    try{
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError||!auth||!auth.user||!(await isApprovedOwner(auth.user))){
        panel.style.display="none";
        list.textContent="Owner access verification failed.";
        return;
      }
      const {data,error}=await client.rpc("owner_list_team_members");
      if(error||!Array.isArray(data)){
        list.textContent="Team records could not be loaded. Check the owner team-list RPC and try again.";
        return;
      }
      if(!data.length){list.textContent="No team profiles yet. Use the invitation form above to add your first staff member.";return;}
      const actionLabels={read:"View",create:"Add",update:"Edit",delete:"Delete",approve:"Approve",export:"Export"};
      const roleOptions=[["supervisor","Supervisor"],["staff","Staff"],["media","Media"],["accounts","Accounts"]];
      list.innerHTML=data.map(member=>{
        const permissions=member.permissions&&typeof member.permissions==="object"&&!Array.isArray(member.permissions)?member.permissions:{};
        const badges=Object.entries(permissions).flatMap(([moduleName,actions])=>{
          if(!Array.isArray(actions))return [];
          return actions.filter(action=>typeof action==="string").map(action=>'<span>'+cicTeamEscape(moduleName.replace(/_/g," "))+' · '+cicTeamEscape(actionLabels[action]||action)+'</span>');
        });
        const display=member.display_name||member.email||"Team member";
        const state=member.approved===true?"Approved":"Pending approval";
        const isOwner=member.role==="owner";
        const controls=isOwner?'<div class="cic-team-muted">Main Admin · Full owner access protected</div>':
          '<div class="cic-team-member-controls"><label>Role<select data-team-role="'+cicTeamEscape(member.user_id)+'">'+roleOptions.map(([value,label])=>'<option value="'+value+'" '+(member.role===value?'selected':'')+'>'+label+'</option>').join("")+'</select></label><label><input type="checkbox" data-team-approved="'+cicTeamEscape(member.user_id)+'" '+(member.approved===true?'checked':'')+' style="width:auto;min-height:0;margin-right:5px">Approved access</label><button type="button" data-team-save="'+cicTeamEscape(member.user_id)+'">Save role & access</button></div>';
        return '<article class="cic-team-member"><div class="cic-team-member-head"><div><strong>'+cicTeamEscape(display)+'</strong><div class="cic-team-muted">'+cicTeamEscape(member.email||"No email on profile")+'</div></div><div><div class="cic-team-role">'+cicTeamEscape(member.role||"unassigned")+'</div><div class="cic-team-state">'+state+'</div></div></div><div class="cic-team-perms">'+(badges.length?badges.join(""):'<span>No permissions assigned</span>')+'</div>'+controls+'</article>';
      }).join("");
      list.querySelectorAll("[data-team-save]").forEach(button=>button.addEventListener("click",async()=>{
        const userId=button.getAttribute("data-team-save");
        const roleSelect=list.querySelector('[data-team-role="'+userId+'"]');
        const approvedBox=list.querySelector('[data-team-approved="'+userId+'"]');
        if(!roleSelect||!approvedBox)return;
        const role=roleSelect.value;
        const permissions=permissionsForTeamRole(role);
        if(!window.confirm("Save "+role+" access for this team member?"))return;
        button.disabled=true;button.textContent="Saving…";
        try{
          const {data:auth,error:authError}=await client.auth.getUser();
          if(authError||!auth||!auth.user||!(await isApprovedOwner(auth.user)))throw new Error("Owner verification failed.");
          const {error}=await client.rpc("owner_set_team_member_access",{_user_id:userId,_role:role,_approved:approvedBox.checked,_permissions:permissions});
          if(error)throw error;
          const note=document.getElementById("cicTeamStatus");if(note)note.textContent="Role and approval updated for "+(data.find(x=>x.user_id===userId)?.email||"team member")+".";
          await loadOwnerTeamList();
        }catch(error){const note=document.getElementById("cicTeamStatus");if(note)note.textContent="Access update failed: "+String(error&&error.message||"Please try again.").slice(0,180);button.disabled=false;button.textContent="Save role & access";}
      }));
    }catch(_){list.textContent="A connection error prevented the team list from loading.";}
  }
  async function openOwnerDashboard(){
    // Fail closed even if a customer calls the exported dashboard function manually.
    const client=db();
    if(!client){
      setOwnerNavVisible(false);
      status("Owner verification is unavailable. Please sign in again.",true);
      return;
    }
    try{
      const {data,error}=await client.auth.getUser();
      if(error||!data||!data.user||!(await isApprovedOwner(data.user))){
        const existing=$("#cicOwnerDashboard");
        if(existing)existing.remove();
        setOwnerNavVisible(false);
        status("Owner access denied. Sign in with an approved owner account.",true);
        return;
      }
    }catch(_){
      const existing=$("#cicOwnerDashboard");
      if(existing)existing.remove();
      setOwnerNavVisible(false);
      status("Owner verification failed. Please sign in again.",true);
      return;
    }
    // Restore the original V18 owner dashboard after a fresh server-verified owner check.
    let dashboard=$("#cicOwnerDashboard");
    if(!dashboard){
      if(!$("#cicOwnerDashboardStyle")){
        const style=document.createElement("style");
        style.id="cicOwnerDashboardStyle";
        style.textContent=`
          #cicOwnerDashboard{position:fixed;inset:0;z-index:10001;background:#f6f1ea;color:#2c1a14;overflow:auto;padding:clamp(14px,4vw,28px);font-family:system-ui,-apple-system,Segoe UI,sans-serif}
          #cicOwnerDashboard .cic-dash-wrap{max-width:760px;margin:0 auto}
          #cicOwnerDashboard .cic-dash-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #e4d7c7;padding-bottom:16px;margin-bottom:18px}
          #cicOwnerDashboard h1{font:400 clamp(27px,6vw,38px)/1.12 Georgia,serif;margin:0 0 7px}
          #cicOwnerDashboard p{color:#59463b;line-height:1.5;margin:0}
          #cicOwnerDashboard .cic-dash-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
          #cicOwnerDashboard .cic-dash-card{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:8px;min-height:112px;padding:16px;border:1px solid #cdbb9f;border-radius:15px;background:#fff;color:#24150f;touch-action:manipulation}
          #cicOwnerDashboard .cic-dash-card strong{font:400 20px Georgia,serif;color:#24150f}
          #cicOwnerDashboard .cic-dash-card span{font-size:13px;color:#59463b;line-height:1.45}
          #cicOwnerDashboard .cic-dash-card:active{transform:scale(.99)}
          #cicOwnerDashboard .cic-alert-count{display:inline-flex;min-width:19px;height:19px;align-items:center;justify-content:center;border-radius:99px;background:#b42318;color:#fff;font:700 10px system-ui;margin-left:6px;padding:0 5px;vertical-align:middle}#cicOwnerDashboard .cic-alert-count[hidden]{display:none}#cicOwnerDashboard .cic-dash-action{border:1px solid #d4af37;border-radius:10px;padding:10px 13px;background:#2c1a14;color:#fff8e7;font-weight:650;touch-action:manipulation}
          #cicOwnerDashboard .cic-dash-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:18px;flex-wrap:wrap}
          #cicOwnerDashboard .cic-dash-section{margin-top:20px}
          #cicOwnerDashboard .cic-dash-section h2{font:400 22px Georgia,serif;margin:0 0 10px}
          #cicOwnerDashboard .cic-dash-note{font-size:12px;margin-top:12px;padding:12px;border-radius:12px;background:#efe5d8}
          @media(max-width:430px){#cicOwnerDashboard{padding:12px}#cicOwnerDashboard .cic-dash-top{gap:8px;padding-bottom:12px;margin-bottom:12px}#cicOwnerDashboard .cic-dash-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#cicOwnerDashboard .cic-dash-card{min-height:92px;padding:11px;gap:5px;border-radius:12px}#cicOwnerDashboard .cic-dash-card strong{font:400 16px/1.15 Georgia,serif}#cicOwnerDashboard .cic-dash-card span{font-size:11px;line-height:1.35}#cicOwnerDashboard .cic-dash-section{margin-top:14px}#cicOwnerDashboard .cic-dash-section h2{font-size:20px;margin-bottom:8px}#cicOwnerDashboard .cic-dash-note{font-size:11px;padding:10px}}
        `;
        document.head.appendChild(style);
      }
      dashboard=document.createElement("div");
      dashboard.id="cicOwnerDashboard";
      dashboard.setAttribute("role","dialog");
      dashboard.setAttribute("aria-modal","true");
      dashboard.setAttribute("aria-label","CRAVE ISLAND CEYLON owner dashboard");
      dashboard.innerHTML=`
        <div class="cic-dash-wrap">
          <header class="cic-dash-top"><div><h1>CRAVE ISLAND CEYLON</h1><p>Owner workspace · Manage your business from one place.</p></div><button class="cic-dash-action" type="button" id="cicDashSignOut">Sign out</button></header>
          <section class="cic-dash-section"><h2>Owner Admin · Quick access</h2>
          <div class="cic-dash-grid">
            <button class="cic-dash-card" type="button" data-open="cicOwnerCatalogueButton" data-section="products"><strong>Owner Products</strong><span>Add and update product details, prices, stock and availability.</span></button>
            <button class="cic-dash-card" type="button" data-open="cicOwnerCatalogueButton" data-section="categories"><strong>Owner Categories</strong><span>Create collections and subcategories, and manage visibility.</span></button>
            <button class="cic-dash-card" type="button" data-open="cicOwnerOrdersButton"><strong>Owner Orders</strong><span>Review incoming orders and manage fulfilment.</span></button>
            <button class="cic-dash-card" type="button" data-open="cicPassportButton"><strong>Owner QR Passport</strong><span>Complete verified product passports and print QR labels.</span></button>
            <button class="cic-dash-card" type="button" data-team-open="1"><strong>Team Access</strong><span>View team roles, approval status and current permissions.</span></button>
            <button class="cic-dash-card" type="button" data-alerts-open="1"><strong>Owner Alerts <span id="cicOwnerAlertCount" class="cic-alert-count" hidden>0</span></strong><span>Open order, stock, expiry and security alerts.</span></button>
          </div>
          <p class="cic-dash-note">This workspace is visible only after the approved owner account is verified. Customers do not receive these owner tools.</p></section>
          <section class="cic-dash-section"><h2>Owner business tools</h2>
          <div class="cic-dash-grid">
            <button class="cic-dash-card" type="button" data-business-tool="reviews"><strong>Feedbacks</strong><span>Open the secure customer reviews and feedback workspace.</span></button>
            <button class="cic-dash-card" type="button" data-business-tool="media"><strong>Social Media</strong><span>Manage the owner media library and social content drafts.</span></button>
            <button class="cic-dash-card" type="button" data-business-tool="media"><strong>Media Clips</strong><span>Open the media library for product photos, reels and clips.</span></button>
            <button class="cic-dash-card" type="button" data-business-tool="scratch"><strong>Scratch Cards</strong><span>Open scratch campaign and reward management.</span></button>
            <button class="cic-dash-card" type="button" data-business-tool="loyalty"><strong>Loyalty</strong><span>Open Island Star Club and loyalty management.</span></button>
            <button class="cic-dash-card" type="button" data-business-tool="certificates"><strong>Certificates</strong><span>Open the protected Certificates and Product QR workspace.</span></button>
          </div>
          <p class="cic-dash-note">Social publishing and customer rewards remain subject to their connected live services; this menu does not create sample records.</p></section>
          <div class="cic-dash-footer"><p>Verified owner access · CRAVE ISLAND CEYLON</p><button class="cic-dash-action" type="button" id="cicDashClose">Back to shop</button></div>
        </div>`;
      document.body.appendChild(dashboard);
      // Make the phone/browser Back action close the owner dashboard instead of leaving the app.
      try{history.pushState({cicOwnerDashboard:true},'','#owner-admin');}catch(_){}
      dashboard.addEventListener("click",async e=>{
        const businessCard=e.target.closest("[data-business-tool]");
        if(businessCard){
          const kind=businessCard.getAttribute("data-business-tool");
          dashboard.style.display="none";
          try{history.pushState({cicOwnerDashboard:true,cicOwnerTool:true},"","#owner-business-tool");}catch(_){}
          if(kind==="certificates"){
            if(typeof window.openModal==="function")window.openModal("controlRoomModal");
            addOwnerMenuReturnButton(dashboard);
            if(typeof window.cicOpenOwnerModule==="function")window.cicOpenOwnerModule("passports");
            else {dashboard.style.display="block";status("The secure Certificates & QR workspace is still loading.",true);}
            return;
          }
          if(typeof window.cicOpenBusinessOps!=="function"){
            dashboard.style.display="block";
            if(history.state&&history.state.cicOwnerDashboard)history.back();
            status("The secure business workspace is still loading. Please reopen Admin in a moment.",true);
            return;
          }
          try{
            const opened=await window.cicOpenBusinessOps(kind);
            if(!opened){
              dashboard.style.display="block";
              if(history.state&&history.state.cicOwnerDashboard)history.back();
              status("This owner workspace could not be opened. Your Admin menu is still available.",true);
            }
          }catch(_){
            dashboard.style.display="block";
            if(history.state&&history.state.cicOwnerDashboard)history.back();
            status("A connection error prevented this owner workspace from opening.",true);
          }
          return;
        }
        const alertsCard=e.target.closest("[data-alerts-open]");
        if(alertsCard){dashboard.style.display="none";try{history.pushState({cicOwnerDashboard:true,cicOwnerTool:true},"","#owner-alerts");}catch(_){}await openOwnerAlertsPanel();return;}
        const teamCard=e.target.closest("[data-team-open]");
        if(teamCard){dashboard.style.display="none";try{history.pushState({cicOwnerDashboard:true,cicOwnerTool:true},"","#owner-team");}catch(_){}await openOwnerTeamPanel();return;}
        const viewCard=e.target.closest("[data-view]");
        if(viewCard){
          const view=viewCard.getAttribute("data-view");
          // Keep the owner menu in the history stack, hidden behind the work area.
          // Android/browser Back then returns to this menu instead of the storefront.
          dashboard.style.display="none";
          try{history.pushState({cicOwnerDashboard:true,cicOwnerTool:true},"","#owner-tool");}catch(_){}
          if(typeof window.openModal==="function")window.openModal("controlRoomModal");
          addOwnerMenuReturnButton(dashboard);
          if(typeof window.showAdminView==="function")window.showAdminView(view);
          return;
        }
        const card=e.target.closest("[data-open]");
        if(card){
          const target=card.getAttribute("data-open");
          const section=card.getAttribute("data-section");
          if(target==="storefront"){dashboard.style.display="none";return;}
          if(target==="mediaModal"||target==="loyaltyModal"||target==="scratchModal"){
            dashboard.style.display="none";
            try{history.pushState({cicOwnerDashboard:true,cicOwnerTool:true},"","#owner-tool");}catch(_){}
            if(typeof window.openModal==="function")window.openModal(target);
            addOwnerMenuReturnButton(dashboard);
            return;
          }
          let tries=0;
          const launch=()=>{
            const b=document.getElementById(target);
            if(b){
              // Preserve the dashboard so Android/browser Back returns to the owner menu.
              dashboard.style.display="none";
              try{history.pushState({cicOwnerDashboard:true,cicOwnerTool:true},"","#owner-tool");}catch(_){}
              addOwnerMenuReturnButton(dashboard);
              b.hidden=false;
              b.click();
              if(section==="categories"||section==="products"){
                const form=document.getElementById(section==="categories"?"cicCategoryForm":"cicProductForm");
                if(form){
                  form.scrollIntoView({behavior:"smooth",block:"start"});
                  const input=form.querySelector("input,select,textarea");
                  if(input)input.focus({preventScroll:true});
                }
              }
              return;
            }
            if(++tries<25){setTimeout(launch,200);return;}
            status("This section is still loading. Please try again in a moment.",true);
          };
          launch();
        }
      });
      $("#cicDashClose").onclick=()=>{
        // Keep the verified owner workspace in memory. Returning from the shop can reopen it without another OTP.
        dashboard.style.display="none";
        if(history.state&&history.state.cicOwnerDashboard)history.back();
      };
      $("#cicDashSignOut").onclick=async()=>{
        const client=db();
        if(client)await client.auth.signOut();
        dashboard.remove();
        try{localStorage.removeItem("cicOwnerSignInPending");sessionStorage.removeItem("cicOwnerOtpVerified");}catch(_){}
        setOwnerNavVisible(false);
        status("You have signed out.");
        if(typeof window.openAdminAccess==="function")window.openAdminAccess();
      };
    }
    dashboard.style.display="block";
    dashboard.scrollTop=0;
    refreshOwnerAlertCount();
  }
  window.addEventListener("popstate",function(event){
    const dashboard=document.getElementById("cicOwnerDashboard");
    if(!dashboard)return;
    if(event.state&&event.state.cicOwnerDashboard){
      // Back from a Control Room/tool panel: close the active work modal and return to Admin, not Home.
      const teamPanel=document.getElementById("cicOwnerTeamPanel");if(teamPanel)teamPanel.style.display="none";const alertsPanel=document.getElementById("cicOwnerAlertsPanel");if(alertsPanel)alertsPanel.style.display="none";
      document.querySelectorAll(".modal.open").forEach(modal=>{if(typeof window.closeModal==="function")window.closeModal(modal.id);else{modal.classList.remove("open");modal.style.display="none";}});
      dashboard.style.display="block";
      dashboard.scrollTop=0;
    }else{
      // Back from the owner menu itself: return to the storefront but preserve the verified dashboard in memory.
      dashboard.style.display="none";
    }
  });
  window.CIC_OPEN_OWNER_DASHBOARD = openOwnerDashboard;
  async function handlePendingOwnerSession(session){
    if(!session||!session.user||handlingPendingOwnerSession)return;
    handlingPendingOwnerSession=true;
    try{
      if(!(await isApprovedOwner(session.user))){
        try{localStorage.removeItem("cicOwnerSignInPending");}catch(_){}
        await recordDeniedOwnerAttempt(); await db().auth.signOut();
        if(typeof window.openAdminAccess==="function")window.openAdminAccess();
        status("This account is not marked as an approved CRAVE ISLAND CEYLON owner. Access was denied.",true);
        return;
      }
      try{localStorage.removeItem("cicOwnerSignInPending");localStorage.setItem("cicOwnerDeviceHint","1");}catch(_){}
      setOwnerNavVisible(true);
      if(typeof window.closeModal==="function")window.closeModal("adminAccessModal");
      else {const modal=$("#adminAccessModal");if(modal)modal.style.display="none";}
      openOriginalControlRoom();
    }catch(_){status("Could not verify the owner session. Please reopen Admin and try again.",true);}
    finally{handlingPendingOwnerSession=false;}
  }
  async function wire(){
    // Capture owner intent before the query parameter is cleaned up below.
    // The modal can be injected after the first page scripts have already run.
    const ownerAccessRequested = new URL(window.location.href).searchParams.get("owner-access") === "1";
    let ownerAutoPromptOpened = false;
    const shouldAutoOpenOwner = () => {
      let deviceHint = false;
      try { deviceHint = localStorage.getItem("cicOwnerDeviceHint") === "1"; } catch (_) {}
      return ownerAccessRequested || deviceHint;
    };
    const maybeOpenOwnerPrompt = () => {
      const modal = document.getElementById("adminAccessModal");
      if (ownerAutoPromptOpened || !shouldAutoOpenOwner() ||
          !modal || modal.dataset.cicRealOtp !== "true" ||
          typeof window.openAdminAccess !== "function") return;
      ownerAutoPromptOpened = true;
      window.setTimeout(() => window.openAdminAccess(), 0);
    };
    // Ensure no owner-only Admin entry is exposed before server-side approval.
    setOwnerNavVisible(false);
    install();
    // Keep observing until the dynamically injected login modal is actually
    // wired. A fixed 20-second timeout could silently disable owner login on
    // slower mobile connections; disconnect as soon as the modal is ready.
    if (!document.getElementById("adminAccessModal")?.dataset.cicRealOtp) {
      const authModalObserver = new MutationObserver(() => {
        const modal = document.getElementById("adminAccessModal");
        install();
        if (modal?.dataset.cicRealOtp === "true") {
          authModalObserver.disconnect();
          maybeOpenOwnerPrompt();
        }
      });
      authModalObserver.observe(document.documentElement, { childList: true, subtree: true });
      window.addEventListener("pagehide", () => authModalObserver.disconnect(), { once: true });
    }
    window.openAdminAccess=async function(){
      const showLogin=()=>{
        setOwnerNavVisible(false);
        if(typeof window.openModal==="function")window.openModal("adminAccessModal");
        else {const m=$("#adminAccessModal");if(m)m.style.display="";}
        const email=$("#adminEmail");
        if(email&&!email.value)email.value=OWNER_EMAILS[0];
        const s=$("#cicOwnerAuthStatus");if(s)s.hidden=true;
      };
      const client=db();
      if(!client){showLogin();return;}
      try{
        const {data,error}=await client.auth.getSession();
        if(error){status("Could not check the saved owner session. Refresh and try again.",true);return;}
        const session=data&&data.session?data.session:null;
        let otpVerified=false;
        try{otpVerified=sessionStorage.getItem("cicOwnerOtpVerified")==="1";}catch(_){}
        // Reuse the already OTP-verified owner session in this tab. Returning
        // from the Control Room to the storefront must not send another code.
        // A restored session in a new tab/device still requires fresh OTP.
        if(session&&session.user&&otpVerified&&await isApprovedOwner(session.user)){
          setOwnerNavVisible(true);
          if(typeof window.closeModal==="function")window.closeModal("adminAccessModal");
          openOriginalControlRoom();
          return;
        }
        if(session){
          const {error:signOutError}=await client.auth.signOut();
          if(signOutError){status("Could not safely end the previous Admin session. Please refresh and try again.",true);return;}
        }
      }catch(_){
        status("Could not prepare secure owner sign-in. Please refresh and try again.",true);
        return;
      }
      showLogin();
    };
    maybeOpenOwnerPrompt();
    const ownerEntryTargets=[document.querySelector(".hero-copy h2"),document.querySelector(".hero-copy"),document.querySelector("header .logo"),document.querySelector(".brand-logo"),document.querySelector("[data-brand-logo]")].filter((el,index,all)=>el&&all.indexOf(el)===index);
    ownerEntryTargets.forEach(target=>{
      if(target.dataset.cicOwnerTrigger)return;target.dataset.cicOwnerTrigger="1";
      let taps=0,timer=0;
      target.addEventListener("click",()=>{taps++;window.clearTimeout(timer);timer=window.setTimeout(()=>{taps=0;},2600);if(taps>=5){taps=0;window.openAdminAccess();}});
    });
    try{
      const ownerUrl=new URL(window.location.href);
      if(ownerUrl.searchParams.get("owner-access")==="1"){
        ownerUrl.searchParams.delete("owner-access");
        history.replaceState(history.state,"",ownerUrl.pathname+ownerUrl.search+ownerUrl.hash);
        // Owner deep links must follow the same fresh email OTP path as
        // tapping Admin; do not reuse a persisted session to bypass email check.
        window.setTimeout(()=>{
          if(typeof window.openAdminAccess==="function")window.openAdminAccess();
          else maybeOpenOwnerPrompt();
        },350);
      }
    }catch(_){}
    window.requestAdminOtp=sendCode;window.verifyAdminOtpDemo=function(){verifyCode();};
    const client=db();
    if(client){
      client.auth.onAuthStateChange((event,session)=>{
        if(event==="SIGNED_OUT"){setOwnerNavVisible(false);try{sessionStorage.removeItem("cicOwnerOtpVerified");}catch(_){}}
        if(session&&session.user)window.setTimeout(async()=>{
          let otpVerified=false;try{otpVerified=sessionStorage.getItem("cicOwnerOtpVerified")==="1";}catch(_){}
          // A restored Supabase session is not proof of a fresh OTP in this tab.
          // Only the explicit OTP verification or verified email-link callback may
          // set cicOwnerOtpVerified and reveal the owner workspace.
          if(otpVerified && await isApprovedOwner(session.user)){
            try{localStorage.setItem("cicOwnerDeviceHint","1");}catch(_){}
            setOwnerNavVisible(true);
          }else setOwnerNavVisible(false);
        },250);
      });
      const url=new URL(window.location.href);
      const hasAuthCallback=url.searchParams.has("code")||url.searchParams.has("token_hash")||url.hash.includes("access_token=")||url.hash.includes("refresh_token=")||url.searchParams.has("error_description")||url.searchParams.has("error");
      if(hasAuthCallback){
        // Supabase's email-link callback may be the step that establishes the
        // owner's persisted session. Never sign out before that session is
        // checked; doing so destroys a valid owner login and sends the owner
        // back to the OTP screen instead of the original Control Room.
        window.setTimeout(async()=>{
          try{
            const {data,error}=await client.auth.getSession();
            const session=!error&&data&&data.session?data.session:null;
            if(session&&session.user&&await isApprovedOwner(session.user)){
              try{sessionStorage.setItem("cicOwnerOtpVerified","1");localStorage.removeItem("cicOwnerSignInPending");}catch(_){}
              setOwnerNavVisible(true);
              if(typeof window.closeModal==="function")window.closeModal("adminAccessModal");
              openOriginalControlRoom();
            }else if(session&&session.user){
              // Team invitations return through the existing approved redirect
              // URL. Route a known team profile to its separate workspace without
              // ever granting owner shortcuts or bypassing the staff approval flag.
              if(url.searchParams.get("team-access")==="1"){
                const {data:teamProfile,error:teamProfileError}=await client.from("staff_profiles").select("role").eq("id",session.user.id).maybeSingle();
                if(!teamProfileError&&teamProfile&&["supervisor","staff","media","accounts"].includes(teamProfile.role)){
                  try{sessionStorage.removeItem("cicOwnerOtpVerified");localStorage.removeItem("cicOwnerSignInPending");}catch(_){}
                  window.location.replace("/team.html");
                  return;
                }
              }
              await recordDeniedOwnerAttempt();
              await client.auth.signOut();
              setOwnerNavVisible(false);
              try{sessionStorage.removeItem("cicOwnerOtpVerified");localStorage.removeItem("cicOwnerSignInPending");}catch(_){}
            }
          }catch(_){}
          // Remove one-time callback parameters only after Supabase has had
          // an opportunity to restore the session. Keep the app path intact.
          try{history.replaceState(history.state,"",url.origin+url.pathname);}catch(_){}
        },500);
      }
      // On a browser previously verified as the owner device, restore the
      // familiar Admin sign-in prompt on the home page when the session expired.
      // This is only a UI hint: every login and every admin action still requires
      // a fresh server-side approved-owner check.
      let ownerDevice=false;
      try{ownerDevice=localStorage.getItem("cicOwnerDeviceHint")==="1";}catch(_){}
      if(ownerDevice&&!hasAuthCallback&&!ownerAccessRequested){
        window.setTimeout(maybeOpenOwnerPrompt,700);
      }
    }
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",wire);else wire();
})();