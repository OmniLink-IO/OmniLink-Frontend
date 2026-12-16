import { createBrowserRouter } from "react-router";
import App from "../App";
import Landing from "../pages/Landing";
import Login from "../components/Login";
import Register from "../components/Register";
import Example from "../pages/Example";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Landing />,
  },
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/register",
    element: <Register />,
  },
  {
    path: "/dashboard",
    element: <App />,
  },
  {
    path: "/example",
    element: <Example />,
  },
]);

export default router