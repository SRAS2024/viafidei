import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * A server page as HTML, the way Next draws it: its async components awaited, wherever they
 * are in it. (React 18's own renderer draws only the ones that are not async.)
 */
export async function renderServer(node: ReactNode): Promise<string> {
  return renderToStaticMarkup((await settle(node)) as ReactElement);
}

async function settle(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(settle)) as Promise<ReactNode>;
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  if (typeof node.type === "function" && node.type.constructor.name === "AsyncFunction") {
    const drawn = (node.type as unknown as (props: unknown) => Promise<ReactNode>)(node.props);
    const settled = await settle(await drawn);
    return isValidElement(settled) && node.key !== null
      ? cloneElement(settled, { key: node.key })
      : settled;
  }
  if (node.props.children === undefined) return node;
  const children = await settle(node.props.children);
  return Array.isArray(children)
    ? cloneElement(node, undefined, ...children)
    : cloneElement(node, undefined, children);
}
