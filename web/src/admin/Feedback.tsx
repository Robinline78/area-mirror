// result of the last action, read aloud by screen readers
export function Feedback({ error, done }: { error: string; done?: string }) {
  return (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="admin-done" role="status">
        {!error && done}
      </p>
    </>
  );
}
