/**
 * pages/Why.jsx - why the shell exists.
 *
 * The page a person reads before deciding whether to adopt the rig: the shape
 * of the problem, what it costs a team that keeps re-porting a site, and the
 * one claim the shell makes about it. The what and the how live on their own
 * pages; this one is the argument, and every claim links to the receipt.
 *
 * Shell conventions kept: usePageMeta lives in the component BODY (an invalid
 * hook call tore the tree down once - keep it here), and identity rides site.*
 * so the template token pass stays clean.
 */
import { Link } from 'react-router-dom'
import usePageMeta from '../hooks/usePageMeta.js'
import site, { routeMeta } from '../site.js'

/** The problem, in the order a team meets it. */
const COST = [
  {
    glyph: '3',
    title: 'A site is three languages',
    body: 'A React landing, a Jekyll docs tree, and CI YAML. The name, the URL, the palette, and the nav are copied into each, because none of the three can import the others. The copies are correct on day one and wrong by the third release.',
  },
  {
    glyph: '⇄',
    title: 'The two halves drift apart',
    body: 'The landing ships one accent and the docs ship the one from the last time somebody edited the theme. The header says one thing about the product and the footer says another, and nothing in the build notices.',
  },
  {
    glyph: '✎',
    title: 'A rebrand is a hunt',
    body: 'Rename the product and you are grepping three languages for the old string, plus the manifest, the OG image, the sitemap, and the JSON-LD. Every miss is invisible until a reader sees the old name in a tab title.',
  },
  {
    glyph: '⚠',
    title: 'Every tree re-ports the same gates',
    body: 'Frontmatter, dead links, prose style, contrast, a11y, the prerender/hydrate parity check. Each was learned the hard way in some repo, fixed there, and forgotten before the next repo needed it.',
  },
  {
    glyph: '⌘',
    title: 'An agent rebuilds it from memory',
    body: 'Asked to ship a site, an agent invents a config shape, a palette, and a build script that are close but not the family\'s. The result looks finished and disagrees with every sibling site on the details that matter.',
  },
]

/** What the shell does about it, one claim per card. */
const ANSWER = [
  { title: 'One identity file', body: <><code>site.config.js</code> holds the name, URL, palette, nav, routes, and app roster. The JS surfaces import it; the surfaces that cannot are generated from it. The brand census refuses the product name anywhere else.</> },
  { title: 'One generated set', body: 'sync writes the docs config, the YAML, the token sheet, the paper map, the pre-paint boot, and the manifest - every one stamped with its source, so a hand edit is drift and drift is a red.' },
  { title: 'Gates that fail at cause', body: 'A gate names the file and the line. Contrast is measured, not eyeballed; a hardcoded colour is refused by name; the baked head is read back and checked.' },
  { title: 'A verb set, not a wiki', body: 'create stamps a real tree, update moves it forward without clobbering the site, sync regenerates, check gates, doctor proves. Each answers in JSON so a CI job or an agent reads it without parsing prose.' },
]

export default function Why() {
  const meta = routeMeta('/why')
  usePageMeta({ siteUrl: site.url, path: '/why', title: meta.title, description: meta.description })
  return (
    <>
      <section className="section">
        <div className="wrap">
          <p className="eyebrow">why</p>
          <h1>A site is one product, not three repos.</h1>
          <p className="lede">
            The shell exists because a site is built by three different tools and the identity is
            copied into all of them. Everything coreforge does follows from that one fact.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">What it costs</h2>
          <p className="sub">The failures are ordinary. That is why they keep happening.</p>
          <ul className="grid">
            {COST.map((c) => (
              <li key={c.title} className="card">
                <p className="eyebrow" aria-hidden="true">{c.glyph}</p>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">What the shell does about it</h2>
          <p className="sub">Four claims, each one a thing the build checks rather than promises.</p>
          <ul className="grid">
            {ANSWER.map((a) => (
              <li key={a.title} className="card">
                <h3>{a.title}</h3>
                <p>{a.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="highlight">
            <h2 className="section-title">What it does not do</h2>
            <p>
              It does not write your pages, choose your palette, or make a bad sentence good. A gate
              can only see what is in the tree: it will refuse a hardcoded colour, not a paragraph
              that should have been shorter. The shell buys correctness of structure and identity,
              and leaves the writing to you.
            </p>
          </div>
          <p className="cta-row">
            <Link className="btn btn-primary" to="/what">What the shell is</Link>
            <Link className="btn btn-ghost" to="/how">How a site joins it</Link>
          </p>
        </div>
      </section>
    </>
  )
}
