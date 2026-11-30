export default function Feedback({ loading, error, children }) {
  if (loading) return <div className="store-loading" role="status"><span className="visually-hidden">Đang tải dữ liệu…</span><i /><i /><i /></div>;
  if (error) return <div role="alert" className="alert alert-danger">{error}</div>;
  return children;
}
