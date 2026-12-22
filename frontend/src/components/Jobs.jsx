import useGetAllJobs from '@/hooks/useGetAllJobs'
import React, { useState } from 'react'
import Navbar from './shared/Navbar'
import FilterCard from './FilterCard'
import Job from './Job';
import { useSelector } from 'react-redux';
import { motion } from 'framer-motion';

const Jobs = () => {
    const [recommended, setRecommended] = useState(true)
    const { loadMore, cursor, loading, error } = useGetAllJobs(recommended)
    const { allJobs } = useSelector(store => store.job)   // got all jobs and searched query from the redux store
    const user = useSelector(store => store.auth.user)

    return (
        <div>
            <Navbar />
            <div className='max-w-7xl mx-auto mt-5'>
                {user?.role === 'student' && (
                    <select aria-label="Sort jobs" className="mb-4 rounded border p-2 text-sm"
                        value={recommended ? 'match' : 'recent'}
                        onChange={event => setRecommended(event.target.value === 'match')}>
                        <option value="match">Recommended</option>
                        <option value="recent">Newest first</option>
                    </select>
                )}
                {error && <p role="alert">{error}</p>}
                <div className='flex gap-5'>
                    <div className='w-20%'>
                        <FilterCard />
                    </div>
                    {
                        allJobs.length <= 0 ? <span>{loading ? 'Loading…' : error ? '' : 'Job not found'}</span> : (
                            <div className='flex-1 h-[88vh] overflow-y-auto pb-5'>
                                <div className='grid grid-cols-3 gap-4'>
                                    {
                                        allJobs.map((job) => (
                                            <motion.div
                                                initial={{ opacity: 0, x: 100 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: -100 }}
                                                transition={{ duration: 0.3 }}
                                                key={job?._id}>
                                                <Job job={job} />
                                            </motion.div>
                                        ))
                                    }
                                </div>
                                {cursor && <button className="my-5 rounded border px-4 py-2"
                                    onClick={loadMore} disabled={loading}>{loading ? 'Loading…' : 'Load more'}</button>}
                            </div>
                        )
                    }
                </div>
            </div>


        </div>
    )
}

export default Jobs