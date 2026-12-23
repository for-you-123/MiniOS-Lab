"""Shared contract for browser smoke checks. Counts refer to entries, not passes."""
SIZES = [(1366,768),(1920,1080),(1280,720),(1536,864)]
CHAPTER_COUNTS = [4, 9, 8, 10, 4]
TOTAL = sum(CHAPTER_COUNTS)

def valid_report(data, size):
    if not isinstance(data, dict):
        return False
    home = data.get('home')
    checks = data.get('checks')
    required = {'catalog', 'fd'}
    if size[0] < 880:
        required.add('drawer')
    else:
        required.update(['35 entries','navigation','terminal','live','knowledge','reference'])
        if len(data.get('pages',{}))!=TOTAL:return False
    return (data.get('viewport') == list(size) and data.get('errors') == []
            and isinstance(home, dict) and home.get('counts') == CHAPTER_COUNTS
            and home.get('rows') == TOTAL and isinstance(checks, list)
            and all(name in checks for name in required))
