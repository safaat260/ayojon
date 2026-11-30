import { Route, Routes } from 'react-router-dom';
import { AppLayout, EventTabsLayout } from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import MyTickets from './pages/attendee/MyTickets.jsx';
import RegisterSessions from './pages/attendee/RegisterSessions.jsx';
import Login from './pages/auth/Login.jsx';
import SignUp from './pages/auth/SignUp.jsx';
import NotFound from './pages/NotFound.jsx';
import AttendeeList from './pages/organizer/AttendeeList.jsx';
import EventForm, { NewEvent } from './pages/organizer/EventForm.jsx';
import OrganizerDashboard from './pages/organizer/OrganizerDashboard.jsx';
import SessionManager from './pages/organizer/SessionManager.jsx';
import VolunteerManagement from './pages/organizer/VolunteerManagement.jsx';
import EventDetails from './pages/public/EventDetails.jsx';
import Home from './pages/public/Home.jsx';
import ManualCheckin from './pages/volunteer/ManualCheckin.jsx';
import QrScanner from './pages/volunteer/QrScanner.jsx';
import VolunteerDashboard from './pages/volunteer/VolunteerDashboard.jsx';

/* Routes are listed in docs/pages-and-routes.md */
export default function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="signup" element={<SignUp />} />

      <Route element={<AppLayout />}>
        <Route index element={<Home />} />
        <Route path="events/:id" element={<EventDetails />} />

        <Route element={<ProtectedRoute role="attendee" />}>
          <Route path="events/:id/register" element={<RegisterSessions />} />
          <Route path="my/tickets" element={<MyTickets />} />
          <Route path="my/tickets/:registrationId" element={<MyTickets />} />
        </Route>

        <Route element={<ProtectedRoute role="organizer" />}>
          <Route path="organizer" element={<OrganizerDashboard />} />
          <Route path="organizer/events/new" element={<NewEvent />} />
          <Route path="organizer/events/:id" element={<EventTabsLayout />}>
            <Route path="edit" element={<EventForm />} />
            <Route path="sessions" element={<SessionManager />} />
            <Route path="attendees" element={<AttendeeList />} />
            <Route path="volunteers" element={<VolunteerManagement />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute role="volunteer" />}>
          <Route path="volunteer" element={<VolunteerDashboard />} />
          <Route path="volunteer/events/:id/scan" element={<QrScanner />} />
          <Route path="volunteer/events/:id/checkin-list" element={<ManualCheckin />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
