import type { ReactNode } from "react";

export interface MoneyColumn<Row> {
  key: string;
  header: string;
  /** A money column is right-aligned, header and cells alike, so the figures share a decimal point. */
  align?: "left" | "money";
  /** The cell that names its row, read before each figure in it. One a table. */
  names?: boolean;
  render: (row: Row) => ReactNode;
}

export interface MoneyTableProps<Row> {
  /** What the table is, read by a screen reader as it is entered. */
  caption: string;
  columns: readonly MoneyColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** One honest sentence for an empty list. Never "0 results". */
  empty: string;
  /** False when no row holds a link: the box is then a stop itself, so the keyboard can scroll it. */
  links?: boolean;
  /** The sums under the figures, as one more row. */
  total?: Row;
  /** Narrower than a full ledger. */
  narrow?: boolean;
}

/** A table of money, scrolling inside itself so its columns never scroll the page sideways. */
export function MoneyTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  links = true,
  total,
  narrow = false,
}: MoneyTableProps<Row>) {
  if (rows.length === 0) return <p>{empty}</p>;

  const line = (row: Row, key: string) => (
    <tr key={key}>
      {columns.map((column) => {
        const className = [
          column.names ? "admin__row-header" : "",
          column.align === "money" ? "admin__money" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const Cell = column.names ? "th" : "td";
        return (
          <Cell
            key={column.key}
            scope={column.names ? "row" : undefined}
            className={className || undefined}
          >
            {column.render(row)}
          </Cell>
        );
      })}
    </tr>
  );

  return (
    <div
      className="admin__scroll"
      {...(links ? {} : { tabIndex: 0, role: "group", "aria-label": `${caption}, table` })}
    >
      <table className={`admin__table finance__table${narrow ? "" : " admin__table--money"}`}>
        <caption className="admin-sr">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={column.align === "money" ? "admin__money" : undefined}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{rows.map((row) => line(row, rowKey(row)))}</tbody>
        {total === undefined ? null : <tfoot>{line(total, "total")}</tfoot>}
      </table>
    </div>
  );
}
