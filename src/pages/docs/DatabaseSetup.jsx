import { useState } from 'react';
import { Copy, CheckCircle, Database, Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import VideoClip from '@/components/VideoClip';
import SCHEMA_SQL from '../../../supabase/schema.sql?raw';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <Button variant="ghost" size="sm" onClick={handleCopy} className="h-7 px-2 text-xs">
      {copied ? <CheckCircle className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copied' : 'Copy'}
    </Button>
  );
}

// The same file the setup page and `npm run init` use — one copy of the schema.


const TABLES = [
  {
    name: 'blog_posts',
    desc: 'Published blog content with JSONB content blocks',
    columns: [
      { name: 'id', type: 'uuid', notes: 'Primary key' },
      { name: 'slug', type: 'text', notes: 'Unique, used in URLs' },
      { name: 'title', type: 'text', notes: 'Post title' },
      { name: 'excerpt', type: 'text', notes: 'Short description' },
      { name: 'content', type: 'jsonb', notes: 'Array of content blocks' },
      { name: 'status', type: 'text', notes: 'draft, needs-review, published' },
      { name: 'category', type: 'text', notes: 'General, How-To, Guide, etc.' },
      { name: 'tags', type: 'text[]', notes: 'Array of tag strings' },
      { name: 'meta_description', type: 'text', notes: 'SEO meta description' },
      { name: 'workspace_id', type: 'uuid', notes: 'FK to workspaces' },
    ],
  },
  {
    name: 'blog_topics',
    desc: 'Topic research pipeline for content planning',
    columns: [
      { name: 'id', type: 'uuid', notes: 'Primary key' },
      { name: 'title', type: 'text', notes: 'Working title' },
      { name: 'primary_keyword', type: 'text', notes: 'Main target keyword' },
      { name: 'search_volume', type: 'integer', notes: 'Monthly search volume' },
      { name: 'keyword_difficulty', type: 'integer', notes: '0-100 score' },
      { name: 'status', type: 'text', notes: 'researched, approved, writing, written' },
      { name: 'research_data', type: 'jsonb', notes: 'Full research payload' },
      { name: 'workspace_id', type: 'uuid', notes: 'FK to workspaces' },
    ],
  },
  {
    name: 'feedback',
    desc: 'Edit diffs that power the learning engine',
    columns: [
      { name: 'id', type: 'uuid', notes: 'Primary key' },
      { name: 'post_id', type: 'uuid', notes: 'FK to blog_posts' },
      { name: 'block_index', type: 'integer', notes: 'Which block was edited' },
      { name: 'original_text', type: 'text', notes: 'AI-generated text' },
      { name: 'edited_text', type: 'text', notes: 'User-corrected text' },
    ],
  },
  {
    name: 'preferences',
    desc: 'Global style rules (tone, structure, vocabulary, formatting)',
    columns: [
      { name: 'id', type: 'uuid', notes: 'Primary key' },
      { name: 'rule', type: 'text', notes: 'Style directive text' },
      { name: 'category', type: 'text', notes: 'tone, structure, vocabulary, formatting' },
      { name: 'active', type: 'boolean', notes: 'Toggle without deleting' },
    ],
  },
  {
    name: 'feedback_embeddings',
    desc: 'Vector store for semantic search of past corrections',
    columns: [
      { name: 'id', type: 'bigint', notes: 'Auto-increment PK' },
      { name: 'feedback_id', type: 'uuid', notes: 'FK to feedback' },
      { name: 'content', type: 'text', notes: 'Formatted text that was embedded' },
      { name: 'embedding', type: 'vector(384)', notes: 'gte-small embedding' },
    ],
  },
  {
    name: 'workspaces',
    desc: 'Your workspace: every post, topic and setting belongs to one',
    columns: [
      { name: 'id', type: 'uuid', notes: 'Primary key' },
      { name: 'name', type: 'text', notes: 'Workspace name' },
      { name: 'slug', type: 'text', notes: 'Unique slug' },
      { name: 'owner_id', type: 'uuid', notes: 'FK to auth.users' },
      { name: 'settings', type: 'jsonb', notes: 'Workspace-level config' },
    ],
  },
];

export default function DatabaseSetup() {
  return (
    <div className="space-y-8">
      {/* Walkthrough clip */}
      <VideoClip
        src="/onboarding/03-database.mp4"
        title="Connect your Supabase project"
        caption="You connect your own Supabase project to this CMS so Claude can edit the CMS just by talking to Supabase. Make sure Claude enables pgvector, then run the schema SQL — after that the tables are set up exactly how the CMS expects."
        duration="0:49"
      />

      {/* Setup steps */}
      <section>
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
          <Database className="w-5 h-5" />
          Database Setup
        </h2>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex-shrink-0 mt-0.5">1</span>
            <div>
              <p className="text-sm font-medium text-slate-700">Create a Supabase project</p>
              <p className="text-xs text-slate-500">
                Go to <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700 underline">supabase.com/dashboard</a> and create a new project. Note the project URL and anon key from Settings &gt; API.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex-shrink-0 mt-0.5">2</span>
            <div>
              <p className="text-sm font-medium text-slate-700">Add the keys to .env</p>
              <p className="text-xs text-slate-500">
                Copy <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">.env.example</code> to <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">.env</code> and fill in <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">VITE_SUPABASE_URL</code> and <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">VITE_SUPABASE_ANON_KEY</code>. Then run <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">npm run dev</code>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex-shrink-0 mt-0.5">3</span>
            <div>
              <p className="text-sm font-medium text-slate-700">Run the schema</p>
              <p className="text-xs text-slate-500">
                Open the CMS and click <strong>Set up your database and account</strong>. Copy the SQL into the Supabase SQL Editor and run it. It creates every table, security rule and helper function, and turns on pgvector. It's safe to run again.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex-shrink-0 mt-0.5">4</span>
            <div>
              <p className="text-sm font-medium text-slate-700">Create your account</p>
              <p className="text-xs text-slate-500">
                Back on the setup page, click <strong>check again</strong>, then create your login. That's it.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Schema SQL */}
      <section>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Complete Schema</h2>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-slate-500">supabase/schema.sql</p>
            <CopyButton text={SCHEMA_SQL} />
          </div>
          <pre className="text-xs bg-slate-950 text-slate-200 p-4 rounded-lg overflow-x-auto font-mono max-h-96 overflow-y-auto">{SCHEMA_SQL}</pre>
        </div>
      </section>

      {/* Table reference */}
      <section>
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-4">
          <Table2 className="w-5 h-5" />
          Table Reference
        </h2>
        <div className="space-y-4">
          {TABLES.map((table) => (
            <div key={table.name} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <code className="text-sm font-semibold font-mono text-slate-800">{table.name}</code>
                <p className="text-xs text-slate-500 mt-0.5">{table.desc}</p>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="text-left px-4 py-2 font-medium text-slate-600 text-xs w-36">Column</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-600 text-xs w-28">Type</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-600 text-xs">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {table.columns.map((col, i) => (
                    <tr key={col.name} className={i < table.columns.length - 1 ? 'border-b border-slate-50' : ''}>
                      <td className="px-4 py-1.5">
                        <code className="text-xs font-mono text-slate-700">{col.name}</code>
                      </td>
                      <td className="px-4 py-1.5">
                        <span className="text-xs text-slate-500">{col.type}</span>
                      </td>
                      <td className="px-4 py-1.5 text-xs text-slate-500">{col.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </section>

      {/* RLS explanation */}
      <section>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Row Level Security (RLS)</h2>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs text-slate-600">
          <p>
            Every table has RLS enabled. The key patterns:
          </p>
          <ul className="space-y-2 ml-4">
            <li className="flex items-start gap-2">
              <span className="text-slate-300">-</span>
              <span><strong className="text-slate-800">Public read for published content:</strong> The <code className="bg-slate-100 px-1 py-0.5 rounded">blog_posts</code> table allows anonymous reads where <code className="bg-slate-100 px-1 py-0.5 rounded">status = 'published'</code>. This is how your public website reads content using the Supabase anon key.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-slate-300">-</span>
              <span><strong className="text-slate-800">Workspace scoping:</strong> Most tables use the <code className="bg-slate-100 px-1 py-0.5 rounded">is_workspace_member()</code> function to restrict access to workspace members only.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-slate-300">-</span>
              <span><strong className="text-slate-800">Authenticated access:</strong> CMS dashboard users (logged in via Supabase Auth) can read and write all posts in their workspace.</span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
