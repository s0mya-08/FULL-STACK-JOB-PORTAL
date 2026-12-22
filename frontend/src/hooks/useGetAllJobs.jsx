import { setAllJobs } from '@/redux/jobSlice'
import { JOB_API_END_POINT } from '@/utils/constant'
import axios from 'axios'
import { useEffect, useState, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'

const useGetAllJobs = (recommended = true) => {
    const dispatch = useDispatch() // Send the selected jobs to Redux.
    const { searchedQuery, allJobs } = useSelector(store => store.job)
    const { user } = useSelector(store => store.auth)
    const [cursor, setCursor] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const activeRequest = useRef(null)
    const match = recommended && user?.role === 'student'

    useEffect(() => {
        dispatch(setAllJobs([]))
        setCursor(null)
        setError('')
        setLoading(false)
        if (!user) return
        const controller = new AbortController()
        activeRequest.current = controller
        setLoading(true)
        axios.get(JOB_API_END_POINT + '/get', {
            params: { keyword: searchedQuery, match },
            withCredentials: true, signal: controller.signal
        }).then(({ data }) => {
            dispatch(setAllJobs(data.jobs))
            setCursor(data.nextCursor)
        }).catch(err => {
            if (!axios.isCancel(err)) setError(err.response?.data?.message || 'Could not load jobs')
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false)
        })
        return () => controller.abort()
    }, [dispatch, user, searchedQuery, match])

    const loadMore = async () => {
        if (!cursor || loading) return
        setLoading(true)
        const { signal } = activeRequest.current
        try {
            const { data } = await axios.get(JOB_API_END_POINT + '/get', {
                params: { keyword: searchedQuery, cursor }, withCredentials: true, signal
            })
            dispatch(setAllJobs([...allJobs, ...data.jobs]))
            setCursor(data.nextCursor)
            setError('')
        } catch (err) {
            if (!axios.isCancel(err)) setError(err.response?.data?.message || 'Could not load jobs')
        } finally {
            if (!signal.aborted) setLoading(false)
        }
    }
    return { loadMore, cursor, loading, error }
}

export default useGetAllJobs
