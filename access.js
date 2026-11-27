'use strict';
const VisitAccess = (() => {
  const bucket = 'https://seamoon-game-20260914.oss-cn-chengdu.aliyuncs.com/';
  const utf8 = new TextEncoder();
  const decode = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
  let envelope;

  async function unlock(password, signal) {
    if (!envelope) {
      const url = document.querySelector('meta[name="visit-key"]').content;
      const response = await fetch(url, {signal, credentials:'omit'});
      if (!response.ok) throw new Error('key unavailable');
      const data = await response.json();
      if (data.version !== 1 || data.iterations !== 600000) throw new Error('unsupported key');
      envelope = data;
    }
    const pass = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey']);
    const wrappingKey = await crypto.subtle.deriveKey(
      {name:'PBKDF2', hash:'SHA-256', salt:decode(envelope.salt), iterations:envelope.iterations},
      pass, {name:'AES-GCM',length:256}, false, ['decrypt']
    );
    let clear;
    try {
      clear = await crypto.subtle.decrypt(
        {name:'AES-GCM',iv:decode(envelope.iv),additionalData:utf8.encode('visit/key/v1')},
        wrappingKey, decode(envelope.sealed)
      );
    } catch {
      const error = new Error('incorrect password');
      error.code = 'password';
      throw error;
    }
    const entry = JSON.parse(new TextDecoder().decode(clear));
    if (!/^visit-scenes-[0-9a-f]{20}\.bin$/.test(entry.object)) throw new Error('invalid media package');
    const key = await crypto.subtle.importKey('raw', decode(entry.key), 'AES-GCM', false, ['decrypt']);
    return {key, url:bucket + entry.object, scenes:entry.scenes, cache:new Map()};
  }

  async function loadClip(grant, clip, controller) {
    const last = clip.start + clip.bytes - 1;
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch(grant.url, {
        headers: {Range:'bytes=' + clip.start + '-' + last},
        credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal
      });
      if (response.status !== 206) {
        await response.body?.cancel();
        throw new Error('media range unavailable');
      }
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== clip.bytes) throw new Error('incomplete media');
      const clear = await crypto.subtle.decrypt(
        {name:'AES-GCM',iv:decode(clip.iv),additionalData:utf8.encode('visit/clip/v1/'+clip.id)},
        grant.key, bytes
      );
      if (controller.signal.aborted) throw new Error('cancelled');
      return URL.createObjectURL(new Blob([clear],{type:'video/mp4'}));
    } finally { clearTimeout(timeout); }
  }

  function media(grant, clip) {
    if (grant.cache.has(clip.id)) return grant.cache.get(clip.id).promise;
    const entry = {controller:new AbortController(), url:null};
    grant.cache.set(clip.id, entry);
    entry.promise = loadClip(grant, clip, entry.controller).then(url => {
      if (grant.cache.get(clip.id) !== entry) {
        URL.revokeObjectURL(url);
        throw new Error('cancelled');
      }
      entry.url = url;
      return url;
    }).catch(error => {
      if (grant.cache.get(clip.id) === entry) grant.cache.delete(clip.id);
      throw error;
    });
    return entry.promise;
  }

  function retain(grant, current, next) {
    if (!grant) return;
    for (const [id, entry] of grant.cache) {
      if (id === current?.id || id === next?.id) continue;
      grant.cache.delete(id);
      entry.controller.abort();
      if (entry.url) URL.revokeObjectURL(entry.url);
    }
  }
  return {unlock, media, retain};
})();
