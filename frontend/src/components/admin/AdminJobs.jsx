import axios from 'axios'
import { JOB_API_END_POINT } from '@/utils/constant'
import React, { useEffect, useState } from 'react'
import Navbar from '../shared/Navbar'
import { Input } from '../ui/input'
import { Button } from '../ui/button' 
import { useNavigate } from 'react-router-dom' 
import { useDispatch, useSelector } from 'react-redux'
import AdminJobsTable from './AdminJobsTable'
import useGetAllAdminJobs from '@/hooks/useGetAllAdminJobs'
import PostJob from './PostJob'
import { setSearchJobByText, setAllAdminJobs } from '@/redux/jobSlice'

const AdminJobs = () => {
  const [editing, setEditing] = useState(null);
  const jobs = useSelector(store => store.job.allAdminJobs);
  useGetAllAdminJobs();
  const [input, setInput] = useState("");
  const [revision, setRevision] = useState(0);
  const [stats, setStats] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(JOB_API_END_POINT + '/dashboard', { withCredentials: true, signal: controller.signal })
      .then(({ data }) => setStats(data.stats)).catch(error => { if (!axios.isCancel(error)) setStats(null); });
    return () => controller.abort();
  }, [revision]);
  const navigate = useNavigate();
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(setSearchJobByText(input));
  }, [input]);
  if (editing) return <PostJob job={editing} onCancel={() => setEditing(null)} onSaved={job => {
    dispatch(setAllAdminJobs(jobs.map(item => item._id === job._id ? job : item)));
    setEditing(null);
  }} />;

  return (
    <div>
      <Navbar />
      <div className='max-w-6xl mx-auto my-10'>
        <div className='flex items-center justify-between my-5'>
          <Input
            className="w-fit"
            value={input}
            placeholder="Filter by name, role"
            onChange={(e) => setInput(e.target.value)}
          />
          <Button onClick={() => navigate("/admin/jobs/create")}>New Jobs</Button>
        </div>
        {stats && <p className="mb-4 text-sm text-gray-600">
          {stats.active} active jobs · {stats.applications.pending} pending · {stats.applications.accepted} accepted · {stats.applications.rejected} rejected
        </p>}
        <AdminJobsTable onEdit={setEditing} onDeleted={id => {
          dispatch(setAllAdminJobs(jobs.filter(job => job._id !== id)));
          setRevision(value => value + 1);
        }} />
      </div>
    </div>
  )
}

export default AdminJobs