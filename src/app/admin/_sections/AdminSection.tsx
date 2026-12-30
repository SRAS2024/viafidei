/** A content page of the console: its one heading, a line on what it is, and the page. */
export function AdminSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">{title}</h1>
        {subtitle ? <p className="admin__lede">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  );
}
