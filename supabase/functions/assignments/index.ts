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
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await auth.auth.getUser(token);
 if(authError||!authData.user)return reply({error:"Invalid session"},401);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 let body:{action?:string;target_participant_id?:string;dare_text?:string;dare_id?:string};
 try{body=await req.json()}catch{return reply({error:"Invalid JSON"},400)}
 const actor=authData.user.id;const args={p_actor_user_id:actor};let result:any,error:any;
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
 case "desk_list":({data:result,error}=await admin.rpc("chrisma_desk_list",args));break;
 case "desk_mark_posted":
  if(!body.dare_id)return reply({error:"Dare ID required."},400);
  ({data:result,error}=await admin.rpc("chrisma_desk_mark_posted",{...args,p_dare_id:body.dare_id}));break;
 default:return reply({error:"Unknown action"},400);
 }
 if(error){const message=error.message??"Request failed";const status=/not authorized|authentication|required|not registered/i.test(message)?403:400;return reply({error:message},status)}
 return reply({data:result});
});