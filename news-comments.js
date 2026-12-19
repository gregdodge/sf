// Comments under Headlines posts, used by news.html and news-post.html.
// They live in the same "comments" collection as review comments (restaurantId: 'news').
import { getFirestore, collection, query, where, getDocs, getDoc, addDoc, deleteDoc, doc, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js';

const esc = v => String(v ?? '').replace(/[&<>"'`\\]/g, c => '&#' + c.charCodeAt(0) + ';');
const bold = v => esc(v).replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, '<b>$1</b>'); // **bold** only; everything else stays plain text

const when = ts => ts?.toDate ? ts.toDate().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'just now';
const time = c => c.createdAt?.toMillis ? c.createdAt.toMillis() : Date.now();

let db, auth, user = null, isAdmin = false;
let posts = [];          // [{ id, card }]
let request = null;      // comments are fetched once per page view

export function showNewsComments(app, list) {
  posts = list;
  if (!db) {
    db = getFirestore(app);
    auth = getAuth(app);
    onAuthStateChanged(auth, async u => {
      user = u;
      isAdmin = false;
      if (u) {
        try { isAdmin = (await getDoc(doc(db, 'users', u.uid))).data()?.isAdmin === true; } catch(e) {}
      }
      draw();
    });
  }
  draw();
}

function getComments() {
  // one post: just its comments. The list page: all news comments in one query.
  const filter = posts.length === 1 ? where('reviewId', '==', posts[0].id) : where('restaurantId', '==', 'news');
  request ||= getDocs(query(collection(db, 'comments'), filter))
    .then(snap => snap.docs.map(d => ({ id: d.id, ...d.data() })))
    .catch(e => { console.warn('Could not load comments:', e.message); request = null; return []; });
  return request;
}

async function draw() {
  if (!posts.length) return;
  const all = await getComments();
  posts.forEach(({ id, card }) => {
    if (card.querySelector('.comment-form')) return; // don't wipe something being typed
    const wrap = document.createElement('div');
    wrap.className = 'comments';
    all.filter(c => c.reviewId === id).sort((a, b) => time(a) - time(b)).forEach(c => {
      const row = document.createElement('div');
      row.className = 'comment';
      row.innerHTML = `
        <a class="comment-user" href="profile.html?user=${esc(encodeURIComponent(c.uid))}">${esc(c.username || 'Anonymous')}</a>
        <span class="comment-date">${when(c.createdAt)}</span>
        ${user && (isAdmin || user.uid === c.uid) ? '<button type="button" class="comment-delete" title="Delete comment">✕</button>' : ''}
        <div class="comment-text">${bold(c.text)}</div>`;
      row.querySelector('.comment-delete')?.addEventListener('click', () => remove(c.id));
      wrap.appendChild(row);
    });
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'review-action comment-toggle';
    toggle.textContent = '💬 Comment';
    toggle.addEventListener('click', () => openForm(wrap, toggle, id));
    // one quiet row, like reviews: Comment, then the admin's Edit and Delete
    let actions = card.querySelector('.comment-actions');
    if (!actions) {
      actions = document.createElement('div');
      actions.className = 'comment-actions';
      const admin = card.querySelector('.post-admin');
      if (admin) actions.appendChild(admin);
      card.appendChild(actions);
    }
    actions.querySelector('.comment-toggle')?.remove();
    actions.prepend(toggle);
    card.querySelector('.comments')?.remove();
    card.appendChild(wrap);
  });
}

function openForm(wrap, toggle, postId) {
  if (!user) { window.location.href = 'profile.html'; return; }
  const form = document.createElement('form');
  form.className = 'comment-form';
  form.innerHTML = `
    <textarea class="form-control input-sm" rows="2" maxlength="1000" placeholder="Write a comment…"></textarea>
    <button type="submit" class="btn btn-danger btn-xs">Post</button>
    <button type="button" class="btn btn-default btn-xs">Cancel</button>
    <span class="comment-status"></span>`;
  const [post, cancel] = form.querySelectorAll('button');
  const input = form.querySelector('textarea');
  cancel.addEventListener('click', () => { form.remove(); draw(); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    post.disabled = true;
    const comment = { reviewId: postId, restaurantId: 'news', uid: user.uid,
      username: user.displayName || user.email.split('@')[0], text };
    try {
      const all = await getComments();
      const ref = await addDoc(collection(db, 'comments'), { ...comment, createdAt: serverTimestamp() });
      const now = new Date();
      all.push({ id: ref.id, ...comment, createdAt: { toMillis: () => +now, toDate: () => now } });
      form.remove();
      draw();
    } catch(err) {
      post.disabled = false;
      form.querySelector('.comment-status').textContent = 'Could not post: ' + err.message;
    }
  });
  toggle.style.display = 'none';
  wrap.appendChild(form);
  input.focus();
}

async function remove(id) {
  if (!confirm('Delete this comment?')) return;
  try {
    await deleteDoc(doc(db, 'comments', id));
    const all = await getComments();
    all.splice(all.findIndex(c => c.id === id), 1);
    draw();
  } catch(e) { alert('Could not delete: ' + e.message); }
}