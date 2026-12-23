#pragma once
// Diagnosis accepts observations only; it never receives a fault-case ID or retained FD.
#include "linux_helpers.hpp"
#include <sys/syscall.h>

struct PipeReaderEvidence {
    pid_t pid; int fd; string target, state, syscall;
    bool confirmed=false;
    string json() const {
        return obj({{"pid",n(pid)},{"fd",n(fd)},{"target",q(target)},
            {"state",q(state)},{"syscall",q(syscall)},{"confirmed",b(confirmed)}});
    }
};
struct PipeCandidate {
    FdObservation writer;
    PipeReaderEvidence reader;
    bool upstream_exited=false;
    string json() const {
        return obj({{"pid",n(writer.pid)},{"fd",n(writer.fd)},{"target",q(writer.target)},
            {"reader_pid",n(reader.pid)},{"reader_fd",n(reader.fd)},
            {"upstream_exited",b(upstream_exited)},
            {"confidence",q(reader.confirmed?"observed_block":"candidate_unconfirmed_block")}});
    }
};
// Input: actual FD tables, read samples, the observed pre-exec pipeline mapping,
// and actual waitid status. A sleeping process alone is not a confirmed reader.
static inline vector<PipeCandidate> diagnose_pipe_writers(
    pid_t controller, bool output_timeout,
    const vector<FdObservation>& fds, const vector<PipeReaderEvidence>& readers,
    const vector<std::pair<string,bool>>& upstream) {
    vector<PipeCandidate> result;
    if(!output_timeout)return result;
    for(const auto& f:fds){
        if(!f.observed()||f.pid!=controller||f.access!="write")continue;
        const auto u=std::find_if(upstream.begin(),upstream.end(),[&](const auto& x){return x.first==f.target&&x.second;});
        if(u==upstream.end())continue;
        const auto r=std::find_if(readers.begin(),readers.end(),[&](const auto& x){return x.pid!=controller&&x.target==f.target;});
        if(r==readers.end())continue;
        // Require a successful FD observation of the downstream read endpoint.
        const auto rf=std::find_if(fds.begin(),fds.end(),[&](const auto& x){return x.observed()&&x.pid==r->pid&&x.fd==r->fd&&x.target==f.target&&x.access=="read";});
        if(rf!=fds.end())result.push_back({f,*r,true});
    }
    return result;
}
