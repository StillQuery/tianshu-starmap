import React from "react";

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

export class StarMapErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="sm-root" style={{ alignItems: "center", justifyContent: "center", padding: 32 }}>
          <div className="sm-box" style={{ maxWidth: 520 }}>
            <h3 style={{ margin: "0 0 8px", color: "#f87171" }}>星图界面渲染异常</h3>
            <div style={{ fontFamily: "monospace", fontSize: 12, marginBottom: 12, wordBreak: "break-all" }}>
              {this.state.error.message}
            </div>
            <button
              type="button"
              className="sm-btn sm-btn-primary"
              onClick={() => this.setState({ error: null })}
            >
              重新加载界面
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
