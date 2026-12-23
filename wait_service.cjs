// WSL may print readiness before its loopback port is reachable from Windows Node.
module.exports=async function waitService(base){
  const start=Date.now();
  for(;;){
    let response;
    try {
      response=await fetch(base+'api/chapters',{signal:AbortSignal.timeout(2000)});
    } catch(error){
      if(Date.now()-start>=10000 || (error.name!=='TimeoutError' &&
        !['ECONNREFUSED','ECONNRESET','ETIMEDOUT'].includes(error.cause?.code)))throw error;
      await new Promise(resolve=>setTimeout(resolve,150));
      continue;
    }
    if(!response.ok || (await response.json()).total!==35)throw Error('Unexpected course service');
    console.log(process.platform,'HTTP ready in',Date.now()-start,'ms');
    return;
  }
};
