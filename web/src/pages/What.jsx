/**
 * pages/What.jsx - what the shell is made of.
 *
 * The parts list, in the order a reader needs it: the one file that holds the
 * identity, the pack that holds the look, the generated set that carries both
 * to the surfaces that cannot import them, the two halves, the gates, and the
 * hooks a site owns. A part is either generated (and stamped) or yours; this
 * page is where that line is written down.
 */
import { Link } from 'react-router-dom'
import usePageMeta from '../hooks/usePageMeta.js'
import site, { routeMeta } from '../site.js'

/** The generated set: what sync writes, and from what. */
const GENERATED = [
  ['docs/_config.yml', 'the Jekyll identity, base URL, and nav'],
  ['docs/freestruct.config.yml', 'the after-build SEO layer: origin plus base path'],
  ['web/src/site.config.js', 'the same identity, readable by the bundle'],
  ['web/src/themes/active.css', 'the pack, plus this site\'s own overrides'],
  ['web/src/theme-paper.js', 'one paper value per scheme, for the switches'],
  ['web/public/theme-boot.js', 'the pre-paint boot and the theme-color meta'],
  ['web/public/site.webmanifest', 'the install name, colours, and icons'],
  ['docs/assets/content.css', 'the prose surface the docs and the landing share'],
  ['docs/assets/docs-theme.css', 'the docs palette, generated from the pack'],
]

/** The gates a tree runs, in the order they bite. */
const GATES = [
  ['CONFIG', 'the identity parses and every field it names resolves'],
  ['TOKENS', 'no stylesheet writes a scale value itself'],
  ['THEME PACK', 'every scheme declares every token the layout reads'],
  ['CONTRAST', 'each surface pair is measured, not eyeballed'],
  ['A11Y', 'skip link, reduced motion, forced colors, print'],
  ['HEAD', 'the baked head is read back: tags real, comments balanced'],
  ['SHIPPED', 'the baked tree is audited after the build, not before'],
  ['THEME BOOT', 'the boot owns the theme-color meta; nothing static competes'],
  ['FRONTMATTER / LINKS / STYLE', 'every docs page has its four fields and no dead link'],
  ['BRAND CENSUS', 'the product name lives in one file and nowhere else'],
]

/** The six hooks a site owns and update never overwrites. */
const HOOKS = [
  ['web/src/pages/routes.jsx', 'the extra routes'],
  ['web/src/pages/nav.js', 'nav extras and drawer sections'],
  ['web/src/pages/shell.jsx', 'layout before and after'],
  ['web/src/pages/seo.js', 'prerender overrides'],
  ['web/src/pages.css', 'page styles'],
  ['web/head.html', 'head extras'],
]

export default function What() {
  const meta = routeMeta('/what')
  usePageMeta({ siteUrl: site.url, path: '/what', title: meta.title, description: meta.description })
  return (
    <>
      <section className="section">
        <div className="wrap">
          <p className="eyebrow">what</p>
          <h1>One file, one pack, one generated set.</h1>
          <p className="lede">
            Everything in the tree is either generated from the identity, consumed by name from the
            theme pack, or owned by you. This page draws that line, because a part that is none of
            the three is a part nobody can keep current.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">The identity</h2>
          <p className="sub"><code>site.config.js</code> is the only file that knows who the site is.</p>
          <p>
            It holds the name, the public URL, the docs mount, the theme pack and its keys, the nav
            vocabulary, the route table, the app roster, and the maker line. The bundle imports it
            directly. The three surfaces that cannot import JavaScript - Jekyll's config, the
            after-build layer's config, and the web manifest - are generated from it by
            <code>sync</code>, and each generated file says so in its own header.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">The generated set</h2>
          <p className="sub">Written by sync. Hand-edited is drift, and drift is a red.</p>
          <div className="table-wrap">
            <table className="attacks">
              <thead>
                <tr><th>File</th><th>What it carries</th></tr>
              </thead>
              <tbody>
                {GENERATED.map(([file, what]) => (
                  <tr key={file}><td><code>{file}</code></td><td>{what}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">The theme</h2>
          <p className="sub">A pack declares values. Primitives consume them by name.</p>
          <p>
            The pack ships the color tokens and the scales - space, radius, type, leading, z-index,
            duration, easing - and the layout never writes a value of its own. The
            <code>TOKENS</code> gate counts the declarations and refuses a literal, and the contrast
            gate measures the pairs the pack ships. A scheme is a block in the pack, not a
            fork of the stylesheet.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">The two halves</h2>
          <p className="sub">A prerendered React landing and a Jekyll docs tree, one palette.</p>
          <p>
            <code>web/</code> builds with Vite and bakes one directory per route, so the first paint
            needs no JavaScript. <code>docs/</code> builds with Jekyll and then runs the after-build
            SEO layer over the rendered HTML. They share the pack, the prose surface, and the nav
            vocabulary, which is why the two read as one product instead of two repos.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">The gates</h2>
          <p className="sub">Each one names the file and the line. A red is a fix, not a mystery.</p>
          <div className="table-wrap">
            <table className="attacks">
              <thead>
                <tr><th>Gate</th><th>What it refuses</th></tr>
              </thead>
              <tbody>
                {GATES.map(([name, what]) => (
                  <tr key={name}><td><code>{name}</code></td><td>{what}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="section-title">What you own</h2>
          <p className="sub">Six hooks, plus your pages, your pack, and your prose.</p>
          <ul className="chips">
            {HOOKS.map(([file]) => (
              <li key={file} className="chip"><code>{file}</code></li>
            ))}
          </ul>
          <p>
            <code>update</code> moves the shell forward and never overwrites these. When a new
            version imports a hook the tree does not have yet, it prints a <code>needs:</code> list
            instead of guessing, and <code>--write-needs</code> seeds them.
          </p>
          <p className="cta-row">
            <Link className="btn btn-primary" to="/how">How a site joins it</Link>
            <Link className="btn btn-ghost" to="/kit">The style guide</Link>
          </p>
        </div>
      </section>
    </>
  )
}
