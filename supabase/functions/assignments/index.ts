import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"https://iamg2r2.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"POST required"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return reply({error:"Server configuration incomplete"},500);
 const token=(req.headers.get("Authorization")??"").replace(/^Bearer\s+/i,"");
 if(!token)return reply({error:"Authentication required"},401);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const tokenHash=await (async()=>{const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)));return [...bytes].map(x=>x.toString(16).padStart(2,"0")).join("");})();
 const {data:participantSessions}=await admin.rpc("chrisma_validate_participant_session",{p_token_hash:tokenHash});
 const participantSession=Array.isArray(participantSessions)?participantSessions[0]:null;
 let actor:string|null=participantSession?.auth_user_id??null;
 if(participantSession){
   await admin.from("participant_sessions").update({last_seen_at:new Date().toISOString()}).eq("token_hash",tokenHash);
 } else {
   const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data:authData,error:authError}=await auth.auth.getUser(token);
   if(!authError&&authData.user)actor=authData.user.id;
 }
 if(!actor)return reply({error:"Invalid session"},401);
 let body:{action?:string;target_participant_id?:string;recipient_participant_id?:string;dare_text?:string;dare_id?:string;enabled?:boolean};
 try{body=await req.json()}catch{return reply({error:"Invalid JSON"},400)}
 const args={p_actor_user_id:actor};let result:any,error:any;
 switch(body.action){
 case "status":({data:result,error}=await admin.rpc("chrisma_assignment_status",args));break;
 case "candidates":({data:result,error}=await admin.rpc("chrisma_assignment_candidates",args));break;
 case "choose":
  if(!body.target_participant_id)return reply({error:"Choose a person first."},400);
  ({data:result,error}=await admin.rpc("chrisma_choose_person",{...args,p_target_participant_id:body.target_participant_id}));break;
 case "start":({data:result,error}=await admin.rpc("chrisma_start_assignments",args));break;
 case "submit_dare":
  if(!body.dare_text)return reply({error:"Write your dare first."},400);
  ({data:result,error}=await admin.rpc("chrisma_submit_dare",{...args,p_dare_text:body.dare_text}));break;
 case "open_dare_settings":({data:result,error}=await admin.rpc("chrisma_open_dare_settings",args));break;
 case "open_dare_candidates":({data:result,error}=await admin.rpc("chrisma_open_dare_candidates",args));break;
 case "submit_open_dare":
  if(!body.dare_text||!body.recipient_participant_id)return reply({error:"Choose a person and write your dare first."},400);
  ({data:result,error}=await admin.rpc("chrisma_submit_open_dare",{...args,p_recipient_participant_id:body.recipient_participant_id,p_dare_text:body.dare_text}));break;
 case "set_open_dares":
  if(typeof body.enabled!=="boolean")return reply({error:"Choose whether Open Dare Mode is on or off."},400);
  ({data:result,error}=await admin.rpc("chrisma_set_open_dares",{...args,p_enabled:body.enabled}));break;
 case "open_dare_desk_list":({data:result,error}=await admin.rpc("chrisma_open_dare_desk_list",args));break;
 case "reject_open_dare":
  if(!body.dare_id)return reply({error:"Dare ID required."},400);
  ({data:result,error}=await admin.rpc("chrisma_reject_open_dare",{...args,p_dare_id:body.dare_id}));break;
 case "my_dares":({data:result,error}=await admin.rpc("chrisma_my_dares",args));break;
 case "desk_selection_status": {
  ({data:result,error}=await admin.rpc("chrisma_desk_selection_status",{p_actor_user_id:actor}));
  break;
 }
 case "desk_list":({data:result,error}=await admin.rpc("chrisma_desk_list",args));break;
 case "desk_archive_list":({data:result,error}=await admin.rpc("chrisma_desk_archive_list",args));break;
 case "desk_mark_posted":
  if(!body.dare_id)return reply({error:"Dare ID required."},400);
  ({data:result,error}=await admin.rpc("chrisma_desk_mark_posted",{...args,p_dare_id:body.dare_id}));break;
 default:return reply({error:"Unknown action"},400);
 }
 if(error){const message=error.message??"Request failed";const status=/not authorized|authentication|required|not registered/i.test(message)?403:400;return reply({error:message},status)}
 return reply({data:result});
});