// Intentionally independent of credentials, Wrangler and Cloudflare transports.
// This coordinator can be exercised against an entirely synthetic deployment.
const validId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function workerState(result){
  const latest=result?.deployments?.[0];
  if(!validId(latest?.id)||latest.versions?.length!==1||latest.versions[0].percentage!==100||!validId(latest.versions[0].version_id)){
    throw Error('Cannot identify a single live Worker version; release blocked.');
  }
  return {id:latest.id,version:latest.versions[0].version_id};
}
export function pagesState(project){
  const live=project?.canonical_deployment;
  if(!validId(live?.id)||live.environment!=='production'||live.latest_stage?.status!=='success'||typeof live.url!=='string'){
    throw Error('Cannot identify a successful production Pages deployment; release blocked.');
  }
  const url=new URL(live.url);
  if(url.protocol!=='https:'||!url.hostname.endsWith('.pages.dev')||url.username||url.password)throw Error('Invalid production Pages deployment URL.');
  return {id:live.id,url:url.origin};
}
const same=(a,b)=>Boolean(a&&b&&a.id===b.id&&(a.version??a.url)===(b.version??b.url));
export function shouldRollback(before,latest,candidate){
  if(same(before,latest))return false;
  if(!candidate||!same(latest,candidate))throw Error('Live version differs from the recorded candidate; automatic rollback blocked.');
  return true;
}
// Deploy only after a complete baseline and successful non-mutating smoke check.
// Rollback is allowed solely for the exact versions created by this release.
// Do not roll back databases, credentials, DNS, or other resources.
export async function guardedRelease({current,deployWorker,deployPages,rollbackWorker,rollbackPages,smoke,record=()=>{}}){
  const before=await current();
  if(!before.worker||!before.pages)throw Error('No rollback baseline; release blocked.');
  await smoke();
  record({kind:'baseline',worker:before.worker,pages:before.pages});
  let worker=null,pages=null;
  try{
    worker=await deployWorker();
    const afterWorker=await current();
    if(!same(afterWorker.worker,worker)||!same(afterWorker.pages,before.pages))throw Error('Worker deployment ownership could not be verified.');
    pages=await deployPages();
    const after=await current();
    if(!same(after.pages,pages)||!same(after.worker,worker))throw Error('Deployment ownership could not be verified.');
    await smoke();
    record({kind:'release',worker,pages});
    return {worker,pages};
  }catch{
    let latest,restoreWorker,restorePages;
    try{
      latest=await current();
      restoreWorker=shouldRollback(before.worker,latest.worker,worker);
      restorePages=shouldRollback(before.pages,latest.pages,pages);
    }catch{
      record({kind:'manual-recovery-required',worker:before.worker,pages:before.pages});
      throw Error('Release failed and live deployment state is unknown or changed externally. Automatic rollback blocked; use the recorded baseline.');
    }
    try{
      if(restorePages){await rollbackPages(before.pages);const state=await current();if(!same(state.pages,before.pages)||!same(state.worker,latest.worker))throw Error('Pages rollback could not be verified.');}
      if(restoreWorker){await rollbackWorker(before.worker);const state=await current();if(state.worker.version!==before.worker.version||!same(state.pages,before.pages))throw Error('Worker rollback could not be verified.');}
      await smoke();
      record({kind:'rollback-verified',worker:before.worker,pages:before.pages});
    }catch{
      record({kind:'manual-recovery-required',worker:before.worker,pages:before.pages});
      throw Error('Release failed and rollback or its smoke test could not be verified. Manual review required.');
    }
    throw Error('Release failed; previous deployment verified. Review staging before retrying.');
  }
}
