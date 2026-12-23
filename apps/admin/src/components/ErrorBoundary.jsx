import { Component } from 'react'
import { LoadError } from './ui'

/** If a screen breaks, the menu stays and the screen says so, instead of a blank page. */
export default class ErrorBoundary extends Component {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="card">
        <LoadError
          error={{ message: 'Something went wrong on this screen. The rest of the admin still works.' }}
          onRetry={() => this.setState({ broken: false })}
        />
      </div>
    )
  }
}
