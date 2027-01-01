import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

const Confirmation = createContext(null)

export function useConfirm() {
  return useContext(Confirmation)
}

export default function ConfirmDialog({ children }) {
  const dialog = useRef(null)
  const [request, setRequest] = useState(null)
  const confirm = useCallback(options => new Promise(resolve => {
    setRequest({ ...options, resolve })
  }), [])

  useEffect(() => {
    if (request) {
      dialog.current.showModal()
      dialog.current.querySelector('[data-cancel]').focus()
    }
  }, [request])

  function finish(accepted) {
    dialog.current.close()
    setRequest(null)
    request.resolve(accepted)
  }

  return <Confirmation.Provider value={confirm}>
    {children}
    <dialog ref={dialog} className="ui-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-message"
      onCancel={event => { event.preventDefault(); finish(false) }}>
      {request && <>
        <h2 id="confirm-title" className="text-lg font-extrabold">{request.title}</h2>
        <p id="confirm-message" className="mt-3 text-sm leading-7 text-slate-600">{request.message}</p>
        <div className="dialog-actions mt-5">
          <button type="button" className={request.danger ? 'btn-danger' : 'btn-primary'} onClick={() => finish(true)}>{request.action}</button>
          <button type="button" className="btn-secondary" data-cancel onClick={() => finish(false)}>لغو</button>
        </div>
      </>}
    </dialog>
  </Confirmation.Provider>
}
