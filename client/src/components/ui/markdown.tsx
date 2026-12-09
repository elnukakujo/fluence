import ReactMarkdown, { type Options } from "react-markdown";
import remarkGfm from "remark-gfm";

/** Every Markdown table scrolls sideways inside its container instead of widening the page or card (phones). */
const components: Options["components"] = {
    table: ({ node: _node, ...props }) => (
        <div className="md-table-scroll">
            <table {...props} />
        </div>
    ),
};

/** The app's one Markdown renderer: GFM on, tables scrollable. Use it instead of importing react-markdown. */
export default function Markdown(props: Options) {
    return <ReactMarkdown remarkPlugins={[remarkGfm]} {...props} components={{ ...components, ...props.components }} />;
}
