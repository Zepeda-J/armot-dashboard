import { Component } from "react";

/** Si una pestaña falla al dibujarse, muestra un aviso con «Reintentar» en lugar de dejar la pantalla en blanco. */
export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("[pestaña]", error, info?.componentStack); }
  componentDidUpdate(prev) {
    // Al cambiar de pestaña se limpia el error.
    if (prev.clave !== this.props.clave && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty" role="alert" style={{ margin: 24 }}>
        <b>Algo salió mal en esta sección</b>
        <p style={{ margin: "6px 0 12px" }}>El resto del dashboard sigue funcionando. Puedes reintentar o cambiar de pestaña.</p>
        <button className="btn btn-primary" onClick={() => this.setState({ error: null })}>Reintentar</button>
        <details style={{ marginTop: 12, fontSize: ".78rem", opacity: 0.7 }}><summary>Detalle técnico</summary>{String(this.state.error?.message || this.state.error)}</details>
      </div>
    );
  }
}
