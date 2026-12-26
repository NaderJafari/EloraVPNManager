import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Hosts from '../pages/hosts';
import Login from '../pages/login';
import Layout from '../layout';
import LazyHelp from 'pages/help/LazyHelp';
import Dashboard from '../pages/dashboard';
import Inbounds from '../pages/inbounds';
import InboundConfigs from 'pages/inbounds_configs';
import Accounts from 'pages/accounts';
import Account from 'pages/accounts/details';
import Usage from 'pages/accounts/Usage';
import Admins, { AdminActivity } from 'pages/admins';
import Admin from 'pages/admins/details';
import AdminGate from 'layout/AdminGate';
import NotFound from './NotFound';
import OwnerRoute from './OwnerRoute';
import StartPage from './StartPage';
import { useLanguage } from 'ui/i18n';
import { readToken } from 'utils/session';
import Users from 'pages/users';
import Customer from 'pages/users/details';
import MyProfile from 'pages/profile';
import Orders from 'pages/orders';
import OrderDetails from 'pages/orders/details';
import Services from '../pages/services';
import Payments from 'pages/payments';
import Payment from 'pages/payments/details';
import Transactions from 'pages/transactions';
import Transaction from 'pages/transactions/details';
import Waiting from 'pages/waiting';
import Search from 'pages/search';
import Activity from 'pages/activity';
import Settings from 'pages/settings';
import PaymentAccount from 'pages/settings/accounts/details';
import Zones from 'pages/zones';
import Notifications from 'pages/notifications';
import Notification from 'pages/notifications/details';
import Campaigns from 'pages/campaigns';
import Zone from 'pages/zones/details';
import Host from 'pages/hosts/details';
import Inbound from 'pages/inbounds/details';
import InboundConfig from 'pages/inbounds_configs/details';
import Campaign from 'pages/campaigns/details';
import NewCampaign from 'pages/campaigns/new';
import InviteCampaign from 'pages/campaigns/invite';
import Discounts from 'pages/discounts';
import AutoMessages from 'pages/auto_messages';
import Offer from 'pages/discounts/details';
import OfferForm from 'pages/discounts/OfferForm';
import OfferResults from 'pages/discounts/Results';
import Service from 'pages/services/details';
import MoneyReport from 'pages/reports';
import Statement from 'pages/reports/Statement';

const PrivateRoute = ({ children }) => {
  const location = useLocation();
  return readToken() ? (
    <>{children}</>
  ) : (
    <Navigate to="/login" replace state={{ from: location }} />
  );
};

const CheckRoute = ({ children }) =>
  readToken() ? <Navigate to="/start" replace /> : <>{children}</>;

const Routerr = () => {
  // texts are translated while they are drawn, so a new language draws every page again
  const language = useLanguage();
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <CheckRoute>
            <Login />
          </CheckRoute>
        }
      />
      {/* customers open this from the bot, without a login */}
      <Route path="/guide/*" element={<LazyHelp audience="customers" />} />
      <Route
        element={
          <PrivateRoute>
            <AdminGate>
              <Layout key={language} />
            </AdminGate>
          </PrivateRoute>
        }
      >
        <Route path="start" element={<StartPage />} />
        <Route path="/" element={<Dashboard />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="waiting" element={<Waiting />} />
        <Route path="search" element={<Search />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetails />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="transactions/:id" element={<Transaction />} />
        <Route path="reports" element={<MoneyReport />} />
        <Route path="users" element={<Users />} />
        <Route path="users/:id" element={<Customer />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="accounts/:id" element={<Account />} />
        <Route path="accounts/:id/usage" element={<Usage />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="notifications/:id" element={<Notification />} />
        <Route path="users/:id/statement" element={<Statement />} />
        <Route path="payments" element={<Payments />} />
        <Route path="payments/:id" element={<Payment />} />
        <Route path="services" element={<Services />} />
        <Route path="services/:id" element={<Service />} />
        <Route path="discounts" element={<Discounts />} />
        <Route path="discounts/new" element={<OfferForm key="new" />} />
        <Route path="discounts/:id" element={<Offer />} />
        <Route path="discounts/:id/edit" element={<OfferForm key="edit" />} />
        <Route path="discounts/:id/results" element={<OfferResults />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="campaigns/new" element={<NewCampaign />} />
        <Route path="campaigns/invite" element={<InviteCampaign />} />
        <Route path="campaigns/:id" element={<Campaign />} />
        <Route path="auto-messages" element={<AutoMessages />} />
        <Route path="profile" element={<MyProfile />} />
        <Route element={<OwnerRoute />}>
          <Route path="admins" element={<Admins />} />
          <Route path="admins/activity" element={<AdminActivity />} />
          <Route path="admins/:id" element={<Admin />} />
          <Route path="activity" element={<Activity />} />
          <Route path="settings" element={<Settings />} />
          <Route path="settings/accounts/:id" element={<PaymentAccount />} />
          <Route path="zones" element={<Zones />} />
          <Route path="zones/:id" element={<Zone />} />
          <Route path="hosts" element={<Hosts />} />
          <Route path="hosts/:id" element={<Host />} />
          <Route path="inbounds" element={<Inbounds />} />
          <Route path="inbounds/:id" element={<Inbound />} />
          <Route path="inbounds/configs" element={<InboundConfigs />} />
          <Route path="inbounds/configs/:id" element={<InboundConfig />} />
        </Route>
        <Route path="help/*" element={<LazyHelp audience="operators" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
};
export default Routerr;
