import { supabase } from '@/integrations/supabase/client';
import { ME, emptySocial } from './community.js';

function checked(result) {
  if (result.error) throw new Error(result.error.message || 'The community service could not be reached.');
  return result.data;
}

function queryWithSignal(query, signal) {
  return signal ? query.abortSignal(signal) : query;
}

function accountMember(row, stats = {}, ownId = '') {
  const username = row.username;
  return {
    id: row.id,
    isAccount: true,
    username,
    handle: username,
    name: row.display_name || username,
    bio: row.bio || '',
    avatarUrl: row.avatar_url || '',
    isPrivate: Boolean(row.is_private),
    isMe: row.id === ownId,
    followers: Number(stats.follower_count) || 0,
    following: Number(stats.following_count) || 0,
    posts: Number(stats.post_count) || 0,
    joined: row.created_at ? new Date(row.created_at).getFullYear() : ''
  };
}

function indexRows(rows, key) {
  const map = new Map();
  for (const row of rows || []) {
    const id = row[key];
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(row);
  }
  return map;
}

function asMillis(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? time : Date.now();
}

export async function loadCommunity(accountId, { signal } = {}) {
  const [profilesResult, ownProfileResult, postsResult, outgoingResult, pendingResult, requestsResult, blocksResult, mutesResult, savesResult, statsResult, notificationsResult] = await Promise.all([
    queryWithSignal(
      supabase.from('profiles').select('id,username,display_name,bio,avatar_url,is_private,created_at').order('created_at', { ascending: false }).limit(1000),
      signal
    ),
    queryWithSignal(
      supabase.from('profiles').select('id,username,display_name,bio,avatar_url,is_private,created_at').eq('id', accountId).single(),
      signal
    ),
    queryWithSignal(
      supabase.from('community_posts').select('id,author_id,source_key,kind,payload,body,rating,listened_on,visibility,created_at').in('kind', ['album', 'song', 'review']).order('created_at', { ascending: false }).limit(100),
      signal
    ),
    queryWithSignal(
      supabase.from('follows').select('follower_id,following_id,status,created_at').eq('follower_id', accountId).eq('status', 'accepted').limit(1000),
      signal
    ),
    queryWithSignal(
      supabase.from('follows').select('follower_id,following_id,status,created_at').eq('follower_id', accountId).eq('status', 'pending').limit(1000),
      signal
    ),
    queryWithSignal(
      supabase.from('follows').select('follower_id,following_id,status,created_at').eq('following_id', accountId).eq('status', 'pending').limit(250),
      signal
    ),
    queryWithSignal(supabase.from('user_blocks').select('blocked_id').eq('blocker_id', accountId).limit(500), signal),
    queryWithSignal(supabase.from('user_mutes').select('muted_id').eq('muter_id', accountId).limit(500), signal),
    queryWithSignal(supabase.from('saved_posts').select('post_id').eq('user_id', accountId).limit(1000), signal),
    queryWithSignal(supabase.from('profile_social_stats').select('profile_id,follower_count,following_count,post_count').limit(1000), signal),
    queryWithSignal(
      supabase.from('notifications').select('id,kind,actor_id,post_id,comment_id,follower_id,created_at,read_at').eq('recipient_id', accountId).order('created_at', { ascending: false }).limit(60),
      signal
    )
  ]);

  const profiles = checked(profilesResult) || [];
  const ownProfileRow = checked(ownProfileResult);
  const posts = checked(postsResult) || [];
  const outgoing = checked(outgoingResult) || [];
  const pendingOutgoing = checked(pendingResult) || [];
  const requests = checked(requestsResult) || [];
  const blocks = checked(blocksResult) || [];
  const mutes = checked(mutesResult) || [];
  const saves = checked(savesResult) || [];
  const rawNotifications = checked(notificationsResult) || [];
  const profileById = new Map(profiles.map((row) => [row.id, row]));
  const stats = new Map((checked(statsResult) || []).map((row) => [row.profile_id, row]));
  const ownProfile = ownProfileRow || profiles.find((row) => row.id === accountId);
  if (!ownProfile) throw new Error('Your account profile is not available yet. Sign out and try again.');
  profileById.set(ownProfile.id, ownProfile);
  const memberRows = profiles.some((row) => row.id === ownProfile.id) ? profiles : [...profiles, ownProfile];
  const members = memberRows.map((row) => accountMember(row, stats.get(row.id), accountId));

  const postIds = posts.map((post) => post.id);
  let likes = [];
  let comments = [];
  let reactions = [];
  if (postIds.length) {
    const [likesResult, commentsResult, reactionsResult] = await Promise.all([
      queryWithSignal(supabase.from('post_likes').select('post_id,user_id').in('post_id', postIds).limit(5000), signal),
      queryWithSignal(supabase.from('community_comments').select('id,post_id,author_id,parent_id,body,created_at').in('post_id', postIds).order('created_at', { ascending: true }).limit(2500), signal),
      queryWithSignal(supabase.from('post_reactions').select('post_id,user_id,reaction').eq('user_id', accountId).in('post_id', postIds).limit(1000), signal)
    ]);
    likes = checked(likesResult) || [];
    comments = checked(commentsResult) || [];
    reactions = checked(reactionsResult) || [];
  }

  const likesByPost = indexRows(likes, 'post_id');
  const commentsByPost = indexRows(comments, 'post_id');
  const myLikes = new Set(likes.filter((row) => row.user_id === accountId).map((row) => row.post_id));
  const myReactions = new Map(reactions.map((row) => [row.post_id, row.reaction]));
  const savedIds = new Set(saves.map((row) => row.post_id));
  const social = emptySocial();

  for (const row of outgoing) {
    const member = profileById.get(row.following_id);
    if (member) social.follows[member.username] = asMillis(row.created_at);
  }
  for (const row of pendingOutgoing) {
    const member = profileById.get(row.following_id);
    if (member) social.followPending[member.username] = asMillis(row.created_at);
  }
  for (const row of requests) {
    const member = profileById.get(row.follower_id);
    if (member) social.followRequests[member.username] = asMillis(row.created_at);
  }
  for (const row of blocks) {
    const member = profileById.get(row.blocked_id);
    if (member) social.blocked[member.username] = 1;
  }
  for (const row of mutes) {
    const member = profileById.get(row.muted_id);
    if (member) social.muted[member.username] = 1;
  }

  const remotePosts = posts.map((row) => {
    const author = profileById.get(row.author_id);
    if (!author) return null;
    const payload = row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload) ? row.payload : {};
    const album = payload.album && typeof payload.album === 'object' ? payload.album : null;
    if (!album?.title) return null;
    const postComments = (commentsByPost.get(row.id) || []).map((comment) => {
      const member = profileById.get(comment.author_id);
      if (!member) return null;
      return {
        id: comment.id,
        user: member.id === accountId ? ME : member.username,
        text: comment.body,
        ts: asMillis(comment.created_at),
        replyTo: comment.parent_id || null
      };
    }).filter(Boolean);
    const liked = myLikes.has(row.id);
    if (liked) social.likes[row.id] = 1;
    if (savedIds.has(row.id)) social.saves[row.id] = 1;
    const reaction = myReactions.get(row.id);
    if (reaction) social.reactions[row.id] = reaction;
    return {
      id: row.id,
      sourceKey: row.source_key,
      type: row.kind,
      user: author.id === accountId ? ME : author.username,
      album,
      albumId: album.id,
      rating: row.rating || 0,
      ts: asMillis(row.created_at),
      listenedOn: row.listened_on,
      text: row.body || '',
      track: payload.track || '',
      favoriteTrack: payload.favoriteTrack || '',
      moods: Array.isArray(payload.moods) ? payload.moods.slice(0, 4) : [],
      listens: Number(payload.listens) || 1,
      // buildFeed adds the viewer's current like to the count, so keep the
      // stored baseline exclusive of that one relationship.
      likes: Math.max(0, (likesByPost.get(row.id) || []).length - (liked ? 1 : 0)),
      liked,
      saved: savedIds.has(row.id),
      reaction: reaction || '',
      comments: postComments,
      own: author.id === accountId,
      remote: true
    };
  }).filter(Boolean);

  const notifications = rawNotifications.map((row) => {
    const actor = profileById.get(row.actor_id);
    return {
      id: row.id,
      kind: row.kind,
      actor: actor ? { username: actor.username, name: actor.display_name || actor.username, avatarUrl: actor.avatar_url || '' } : { username: '', name: 'A listener', avatarUrl: '' },
      postId: row.post_id,
      commentId: row.comment_id,
      followerId: row.follower_id,
      createdAt: asMillis(row.created_at),
      readAt: row.read_at ? asMillis(row.read_at) : null
    };
  });

  return {
    connected: true,
    status: 'ready',
    members,
    posts: remotePosts,
    collections: [],
    paths: [],
    notifications,
    social,
    profile: {
      username: ME,
      handle: ownProfile.username,
      name: ownProfile.display_name || ownProfile.username,
      bio: ownProfile.bio || '',
      avatarUrl: ownProfile.avatar_url || '',
      isPrivate: ownProfile.is_private
    }
  };
}

export async function lookupPrivateMemberByHandle(handle) {
  const { data, error } = await supabase.rpc('lookup_private_profile_by_handle', { candidate: handle });
  if (error) throw new Error(error.message || 'The listener could not be found.');
  const row = data?.[0];
  if (!row) return null;
  return accountMember({ ...row, display_name: row.username, created_at: null }, {}, '');
}

export async function setPostLike(accountId, postId, active) {
  const result = active
    ? await supabase.from('post_likes').upsert({ user_id: accountId, post_id: postId }, { onConflict: 'post_id,user_id', ignoreDuplicates: true })
    : await supabase.from('post_likes').delete().eq('user_id', accountId).eq('post_id', postId);
  checked(result);
}

export async function setFollow(accountId, targetId, active) {
  if (active) {
    // A previously declined request can be retried; pending and accepted
    // relationships are represented explicitly by the client state.
    checked(await supabase.from('follows').delete().eq('follower_id', accountId).eq('following_id', targetId).eq('status', 'rejected'));
    return checked(await supabase.from('follows').insert({ follower_id: accountId, following_id: targetId }).select('status').single());
  }
  checked(await supabase.from('follows').delete().eq('follower_id', accountId).eq('following_id', targetId));
}

export async function respondToFollowRequest(accountId, requesterId, accept) {
  const status = accept ? 'accepted' : 'rejected';
  const result = await supabase.from('follows')
    .update({ status })
    .eq('follower_id', requesterId)
    .eq('following_id', accountId)
    .eq('status', 'pending');
  checked(result);
}

export async function setPostSave(accountId, postId, active) {
  const result = active
    ? await supabase.from('saved_posts').upsert({ user_id: accountId, post_id: postId }, { onConflict: 'user_id,post_id', ignoreDuplicates: true })
    : await supabase.from('saved_posts').delete().eq('user_id', accountId).eq('post_id', postId);
  checked(result);
}

export async function setPostReaction(accountId, postId, reaction) {
  const result = reaction
    ? await supabase.from('post_reactions').upsert({ user_id: accountId, post_id: postId, reaction }, { onConflict: 'post_id,user_id' })
    : await supabase.from('post_reactions').delete().eq('user_id', accountId).eq('post_id', postId);
  checked(result);
}

export async function createCommunityComment(accountId, postId, body, parentId = null) {
  const result = await supabase.from('community_comments').insert({ author_id: accountId, post_id: postId, body, parent_id: parentId });
  checked(result);
}

export async function removeCommunityComment(commentId) {
  checked(await supabase.from('community_comments').delete().eq('id', commentId));
}

export async function publishDiaryPost(accountId, post, existingId = null) {
  const payload = {
    album: post.album,
    track: post.track || '',
    favoriteTrack: post.favoriteTrack || '',
    moods: post.moods || [],
    listens: post.listens || 1
  };
  const row = {
    kind: post.type === 'song' ? 'song' : post.type === 'review' || post.text ? 'review' : 'album',
    payload,
    body: String(post.text || '').slice(0, 2000),
    rating: post.rating || null,
    listened_on: post.listenedOn || (post.ts ? new Date(post.ts).toISOString().slice(0, 10) : null),
    visibility: 'public'
  };
  const result = existingId
    ? await supabase.from('community_posts').update(row).eq('id', existingId)
    : await supabase.from('community_posts').insert({ ...row, author_id: accountId, source_key: post.id });
  checked(result);
}

export async function unpublishDiaryPost(postId) {
  checked(await supabase.from('community_posts').delete().eq('id', postId));
}

export async function fileCommunityReport(accountId, postId, reason = 'other') {
  checked(await supabase.from('community_reports').insert({ reporter_id: accountId, post_id: postId, reason }));
}

export async function setUserBlock(accountId, targetId, active) {
  const result = active
    ? await supabase.from('user_blocks').upsert({ blocker_id: accountId, blocked_id: targetId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
    : await supabase.from('user_blocks').delete().eq('blocker_id', accountId).eq('blocked_id', targetId);
  checked(result);
}

export async function setUserMute(accountId, targetId, active) {
  const result = active
    ? await supabase.from('user_mutes').upsert({ muter_id: accountId, muted_id: targetId }, { onConflict: 'muter_id,muted_id', ignoreDuplicates: true })
    : await supabase.from('user_mutes').delete().eq('muter_id', accountId).eq('muted_id', targetId);
  checked(result);
}

export async function saveAccountProfile(accountId, { name, bio, avatarUrl, isPrivate }) {
  let remoteAvatar = avatarUrl || null;
  const avatarPath = `${accountId}/avatar.jpg`;
  if (avatarUrl?.startsWith('data:image/jpeg;base64,')) {
    const image = await fetch(avatarUrl).then((response) => response.blob());
    checked(await supabase.storage.from('avatars').upload(avatarPath, image, {
      contentType: 'image/jpeg',
      upsert: true,
      cacheControl: '3600'
    }));
    remoteAvatar = supabase.storage.from('avatars').getPublicUrl(avatarPath).data.publicUrl + `?v=${Date.now()}`;
  } else if (avatarUrl && !avatarUrl.startsWith('https://')) {
    remoteAvatar = null;
  }

  checked(await supabase.from('profiles').update({
    display_name: String(name || '').trim().slice(0, 40),
    bio: String(bio || '').trim().slice(0, 160),
    avatar_url: remoteAvatar,
    is_private: Boolean(isPrivate)
  }).eq('id', accountId));

  if (!avatarUrl && supabase.storage) {
    const { error } = await supabase.storage.from('avatars').remove([avatarPath]);
    if (error && !String(error.message).toLowerCase().includes('not found')) throw new Error(error.message);
  }

  return { name: String(name || '').trim().slice(0, 40), bio: String(bio || '').trim().slice(0, 160), avatarUrl: remoteAvatar || '', isPrivate: Boolean(isPrivate) };
}

export async function markCommunityNotificationsRead(accountId, ids = []) {
  let query = supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', accountId).is('read_at', null);
  if (ids.length) query = query.in('id', ids);
  checked(await query);
}

export function subscribeCommunity(accountId, onChange) {
  const channel = supabase
    .channel(`house-of-sounds-${Math.random().toString(36).slice(2, 9)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'community_posts' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'follows' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'post_reactions' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'community_comments' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${accountId}` }, onChange)
    .subscribe();
  return () => {
    void supabase.removeChannel(channel).catch(() => {});
  };
}
