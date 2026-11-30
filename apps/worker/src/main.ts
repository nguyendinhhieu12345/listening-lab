import { Worker } from 'bullmq';
import IORedis from 'ioredis';
const connection=new IORedis({host:process.env.REDIS_HOST??'localhost',port:Number(process.env.REDIS_PORT??6379),password:process.env.REDIS_PASSWORD||undefined,maxRetriesPerRequest:null});
const worker=new Worker('audio-processing',async job=>{console.log(`Processing ${job.id}: ${job.name}`); if(job.name==='transcribe-audio'){const url=process.env.AI_SERVICE_URL??'http://localhost:8001';const response=await fetch(`${url}/health`);if(!response.ok)throw new Error(`AI service health check failed: ${response.status}`);return {accepted:true,note:'Connect transcription workflow here'};}throw new Error(`Unsupported job type: ${job.name}`);},{connection,concurrency:2});
worker.on('completed',job=>console.log(`Job ${job.id} completed`));worker.on('failed',(job,error)=>console.error(`Job ${job?.id} failed`,error));
async function shutdown():Promise<void>{await worker.close();await connection.quit();} process.on('SIGINT',()=>void shutdown());process.on('SIGTERM',()=>void shutdown());console.log('Listening Lab worker started; queue: audio-processing');
