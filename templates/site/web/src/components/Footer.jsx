import site from '../site.js'

/** The ONE footer: copyright + the __MAKER_LABEL__ link, nothing else. */
export default function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <span>© {year} <a href={site.org.url} target="_blank" rel="noopener">{site.org.name}</a></span>
      </div>
    </footer>
  )
}
