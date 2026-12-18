import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type AppInstance } from './app.js';

describe('Ajaia Docs API', () => {
  let instance: AppInstance;

  beforeEach(() => {
    instance = createApp(':memory:');
  });

  afterEach(() => {
    instance.db.close();
  });

  it('requires authentication for protected endpoints and supports demo login', async () => {
    const unauth = await request(instance.app).get('/api/docs');
    expect(unauth.status).toBe(401);

    const agent = request.agent(instance.app);
    const login = await agent.post('/api/auth/demo-login').send({ email: 'alice@ajaia.dev' });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe('alice@ajaia.dev');

    const docs = await agent.get('/api/docs');
    expect(docs.status).toBe(200);
    expect(docs.body.documents.length).toBeGreaterThanOrEqual(3);
  });

  it('creates, renames, sanitizes rich text, and persists documents', async () => {
    const alice = request.agent(instance.app);
    await alice.post('/api/auth/demo-login').send({ email: 'alice@ajaia.dev' });

    const created = await alice.post('/api/docs').send({ title: 'Sprint Plan' });
    expect(created.status).toBe(201);
    const docId = created.body.document.id as string;

    const updated = await alice.patch(`/api/docs/${docId}`).send({
      title: 'Q2 Sprint Plan',
      contentHtml:
        '<h1>Goals</h1><p><strong>Bold</strong> and <u>underlined</u></p><script>alert("xss")</script>',
      createVersion: true,
      versionLabel: 'Initial draft',
    });

    expect(updated.status).toBe(200);
    expect(updated.body.document.title).toBe('Q2 Sprint Plan');
    expect(updated.body.document.contentHtml).toContain('<strong>Bold</strong>');
    expect(updated.body.document.contentHtml).toContain('<u>underlined</u>');
    expect(updated.body.document.contentHtml).not.toContain('<script>');

    const fetched = await alice.get(`/api/docs/${docId}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.document.title).toBe('Q2 Sprint Plan');
  });

  it('enforces owner, editor, and viewer sharing permissions and revocation', async () => {
    const alice = request.agent(instance.app);
    const bob = request.agent(instance.app);
    const carol = request.agent(instance.app);

    await alice.post('/api/auth/demo-login').send({ email: 'alice@ajaia.dev' });
    await bob.post('/api/auth/demo-login').send({ email: 'bob@ajaia.dev' });
    await carol.post('/api/auth/demo-login').send({ email: 'carol@ajaia.dev' });

    // Alice creates a private doc
    const createRes = await alice.post('/api/docs').send({ title: 'Design Spec' });
    const docId = createRes.body.document.id as string;

    // Bob and Carol cannot access yet
    expect((await bob.get(`/api/docs/${docId}`)).status).toBe(403);
    expect((await carol.get(`/api/docs/${docId}`)).status).toBe(403);

    // Share with Bob as editor and Carol as viewer
    await alice.post(`/api/docs/${docId}/share`).send({ email: 'bob@ajaia.dev', role: 'editor' });
    await alice.post(`/api/docs/${docId}/share`).send({ email: 'carol@ajaia.dev', role: 'viewer' });

    // Bob can edit, cannot delete
    const bobEdit = await bob.patch(`/api/docs/${docId}`).send({ title: 'Design Spec v2' });
    expect(bobEdit.status).toBe(200);
    expect(bobEdit.body.document.accessRole).toBe('editor');
    expect((await bob.delete(`/api/docs/${docId}`)).status).toBe(403);

    // Carol can view, cannot edit
    const carolGet = await carol.get(`/api/docs/${docId}`);
    expect(carolGet.status).toBe(200);
    expect(carolGet.body.document.accessRole).toBe('viewer');
    const carolEdit = await carol.patch(`/api/docs/${docId}`).send({ title: 'Hijack' });
    expect(carolEdit.status).toBe(403);

    // Alice revokes Carol
    const revoke = await alice.delete(`/api/docs/${docId}/share/user-carol`);
    expect(revoke.status).toBe(200);
    expect((await carol.get(`/api/docs/${docId}`)).status).toBe(403);
  });

  it('imports .md and .txt files into editable documents and rejects unsupported types', async () => {
    const alice = request.agent(instance.app);
    await alice.post('/api/auth/demo-login').send({ email: 'alice@ajaia.dev' });

    const mdBuffer = Buffer.from('# Release Notes\n\n- Added **rich text**\n- Added sharing\n');
    const mdRes = await alice
      .post('/api/docs/import')
      .attach('file', mdBuffer, 'release-notes.md');

    expect(mdRes.status).toBe(201);
    expect(mdRes.body.document.title).toBe('release-notes');
    expect(mdRes.body.document.contentHtml).toContain('<h1>Release Notes</h1>');
    expect(mdRes.body.document.contentHtml).toContain('<strong>rich text</strong>');

    const txtRes = await alice
      .post('/api/docs/import')
      .attach('file', Buffer.from('First paragraph.\n\nSecond paragraph.'), 'meeting.txt');
    expect(txtRes.status).toBe(201);
    expect(txtRes.body.document.contentHtml).toContain('<p>First paragraph.</p>');

    const badRes = await alice
      .post('/api/docs/import')
      .attach('file', Buffer.from('binary'), 'payload.exe');
    expect(badRes.status).toBe(415);
  });

  it('supports version checkpoints and restoring earlier versions', async () => {
    const alice = request.agent(instance.app);
    await alice.post('/api/auth/demo-login').send({ email: 'alice@ajaia.dev' });

    const created = await alice.post('/api/docs').send({
      title: 'Draft v1',
      contentHtml: '<p>Original content</p>',
    });
    const docId = created.body.document.id as string;

    await alice.patch(`/api/docs/${docId}`).send({
      title: 'Draft v2',
      contentHtml: '<p>Modified content</p>',
    });

    const versionsRes = await alice.get(`/api/docs/${docId}/versions`);
    expect(versionsRes.status).toBe(200);
    const originalVersion = versionsRes.body.versions[0];

    const restored = await alice.post(`/api/docs/${docId}/versions/${originalVersion.id}/restore`);
    expect(restored.status).toBe(200);
    expect(restored.body.document.title).toBe('Draft v1');
    expect(restored.body.document.contentHtml).toContain('Original content');
  });
});
