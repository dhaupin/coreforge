/**
 * pages/How.jsx - how a site joins the shell.
 *
 * The path, in the order it happens, with the command that does each step and
 * the thing a reader should see when it worked. The page is written for the
 * two readers the shell actually has: a person on a first adoption, and an
 * agent that has to get from an empty repo to a green check without guessing.
 */
import { Link } from 'react-router-dom'
import usePageMeta from '../hooks/usePageMeta.js'
import site, { routeMeta } from '../site.js'

/** The path: command, then the receipt that it worked. */
const STEPS = [
  {
    n: '01',
    title: 'Stamp the tree',
    cmd: 'npx coreforge create ./my-site',
    body: <>Answer three questions - name, URL, repo - or hand it a <code>site.json</code>. create writes the landing, the docs tree, the identity file, the packs slot, and the two CI lanes. It never clobbers a file that already exists, so a second run is safe.</>,
    see: 'a doctor-clean tree, before you have written a word',
  },
  {
    n: '02',
    title: 'Rebrand in one file',
    cmd: 'edit site.config.js && npx coreforge sync',
    body: 'The identity, the theme pack and its keys, the nav vocabulary, and the route table all live in that one file. sync regenerates the docs config, the YAML, the token sheet, the paper map, the pre-paint boot, and the manifest from it.',
    see: 'sync: PASS, and every generated file naming its source',
  },
  {
    n: '03',
    title: 'Write your pages',
    cmd: 'web/src/pages/  docs/*.md',
    body: 'Replace the sample pages. Keep the route shape: the sitemap, the prerender list, and the per-page meta all read the same route table. A docs page needs its four frontmatter fields; a landing page owns its copy and its components.',
    see: 'your product, in the shell\'s voice and palette',
  },
  {
    n: '04',
    title: 'Gate it',
    cmd: 'npx coreforge check && npx coreforge doctor',
    body: 'check runs the gates over the tree - that is the verb CI calls. doctor adds the truth battery: the config, placeholder residue, the derived surfaces, then the gates. Both answer in JSON, and both name a file and a line when they refuse.',
    see: 'doctor: 0 fail(s) - PASS',
  },
  {
    n: '05',
    title: 'Ship, then keep it current',
    cmd: 'npx coreforge update',
    body: 'The docs lane builds, SEO-checks, and deploys on push; the web half deploys to its host. When the shell moves, update brings the new shell in without clobbering the site, and prints a needs: list for any hook it imports that the tree lacks.',
    see: 'the site still green on the new shell',
  },
]

export default function How() {
  const meta = routeMeta('/how')
  usePageMeta({ siteUrl: site.url, path: '/how', title: meta.title, description: meta.description })
  return (
    <>
      <section className="section">
        <div className="wrap">
          <p className="eyebrow">how</p>
          <h1>From an empty repo to a green check.</h1>
          <p className="lede">
            Five steps, one command each. The point of the shell is that none of them asks you to
            remember a shape from another repo: the command writes it, and the gate proves it.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <ol className="grid">
            {STEPS.map((s) => (
              <li key={s.n} className="card">
                <p className="eyebrow">{s.n}</p>
                <h2 className="section-title">{s.title}</h2>
                <p><code className="code">{s.cmd}</code></p>
                <p>{s.body}</p>
                <p className="sub">You should see: {s.see}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="highlight">
            <h2 className="section-title">When it refuses</h2>
            <p>
              A refusal names the file and the line, and it stops at the first one, so a red is one
              fix rather than a list. A generated file that has drifted says so and asks for
              <code>sync</code>; a literal in a stylesheet names the declaration and the token it
              wanted. Nothing in the gate set is advisory: <code>doctor</code> exits zero only when
              nothing failed.
            </p>
          </div>
          <p className="cta-row">
            <Link className="btn btn-primary" to="/why">Why the shell exists</Link>
            <Link className="btn btn-ghost" to="/what">What it is made of</Link>
          </p>
        </div>
      </section>
    </>
  )
}
