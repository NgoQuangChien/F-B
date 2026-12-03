
import {BrowserRouter as Router, Routes, Route} from 'react-router-dom'


import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css';
import SocketListener from './configs/socket'

import AppRouter from './router/Router'
import './App.css'

function App() {

  return (
      <Router>
        <SocketListener/>
        <AppRouter/>
        <ToastContainer
          position='top-right'
          autoClose={10000}
        />
      </Router>
  )
}

export default App
