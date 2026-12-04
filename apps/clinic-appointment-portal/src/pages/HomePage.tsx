import { Link, slotHeldNotice } from "@aegis/a11y-core";
import { CLINICS } from "../fixtures/clinic-fixtures";
import { ClinicLayout } from "../layout/ClinicLayout";

export function HomePage() {
  return (
    <ClinicLayout title="Book or change a clinic appointment" pageKey="home">
      <h1>Book or change a clinic appointment</h1>
      <p className="clinic-lead">Choose a clinic, a time that suits you and any support you need at the visit.</p>
      <div className="clinic-cards">
        <section className="clinic-card" aria-labelledby="home-book">
          <h2 id="home-book">New appointment</h2>
          <p>Pick a clinic and appointment type, then a person and a time. {slotHeldNotice()}</p>
          <p>
            <Link to="/book" className="clinic-cta">
              Book an appointment
            </Link>
          </p>
        </section>
        <section className="clinic-card" aria-labelledby="home-manage">
          <h2 id="home-manage">Already booked?</h2>
          <p>Use your booking reference to see, move or cancel your appointment.</p>
          <p>
            <Link to="/manage">Manage a booking</Link>
          </p>
        </section>
      </div>
      <h2>Our clinics</h2>
      <ul className="clinic-list">
        {CLINICS.map((clinic) => (
          <li key={clinic.id}>
            <strong>{clinic.name}</strong>, {clinic.addressLine}. Access: {clinic.accessFeatures.join(", ")}.
          </li>
        ))}
      </ul>
    </ClinicLayout>
  );
}
