// Athlete name with this season's dorsal (dorsals change every year; identity is the name).
export function AthleteName({ athlete }) {
  if (!athlete) return null;
  return (
    <>
      {athlete.nome}
      {athlete.dorsal && <span className="dorsal"> {athlete.dorsal}</span>}
    </>
  );
}
