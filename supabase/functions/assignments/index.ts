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
 let body:{action?:string;target_participant_id?:string;dare_text?:string;dare_id?:string};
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
 case "my_dares":({data:result,error}=await admin.rpc("chrisma_my_dares",args));break;
 case "desk_selection_status": {
  const {data:operator,error:operatorError}=await admin.schema("private").from("operator_users").select("user_id").eq("user_id",actor).maybeSingle();
  if(operatorError||!operator)return reply({error:"not authorized"},403);
  const [{data:people,error:peopleError},{data:picks,error:picksError}]=await Promise.all([
   admin.from("participants").select("id,display_name,auth_user_id").eq("is_active",true).order("display_name"),
   admin.schema("private").from("assignments").select("picker_user_id")
  ]);
  if(peopleError||picksError)return reply({error:"Could not load selection status"},500);
  const picked=new Set((picks||[]).map((item:any)=>item.picker_user_id));
  result=(people||[]).map((person:any)=>({participant_id:person.id,display_name:person.display_name,has_selected:!!person.auth_user_id&&picked.has(person.auth_user_id)}));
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