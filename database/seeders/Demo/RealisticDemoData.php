<?php

declare(strict_types=1);

namespace Database\Seeders\Demo;

use App\Enums\RoomUserRole;
use App\Jobs\ProcessRecording;
use App\Models\Recording;
use App\Models\Role;
use App\Models\Server;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Telescope\Telescope;

/**
 * Fills the demo system with the anonymous bulk data of a mid-sized university installation.
 *
 * The volumes and distributions (users, rooms, room settings, members, favorites, meetings per room, start times,
 * durations, participants, per-minute statistics and attendance within the retention period) were derived from the
 * aggregates of a real production system. All names are fictional and the data does not contain any record of it.
 * The data is generated relative to the current date with a fixed random seed. It never touches the named demo users
 * and their rooms, so the system tests keep working on top of it.
 */
class RealisticDemoData
{
    private const int STAFF_COUNT = 310;

    private const int STUDENT_COUNT = 1740;

    /** Age of the system (~5.75 years) */
    private const int SYSTEM_AGE_DAYS = 2100;

    /** Retention period of meeting statistics and attendance in days */
    private const int RETENTION_DAYS = 365;

    private const int CHUNK_SIZE = 2000;

    private const array FIRST_NAMES = ['Gary', 'Elena', 'Sumner', 'Henri', 'George', 'Eric', 'Crystal', 'Joshua', 'Leopoldo', 'Iago', 'Brandee', 'Çağla', 'David', 'Yvonne', 'Onur', 'Alonso', 'David', 'Amanda', 'Christiane', 'Savaş', 'İclal', 'Berrak', 'Demet', 'Anant', 'Talat', 'Kıvılcım', 'Daniel', 'Philippe', 'Garazi', 'Sebastian', 'Benjamin', 'Angelika', 'Derin', 'Amorette', 'Lucas','Merle', 'Manuela', 'Muharrem', 'Jenifer', 'Julen', 'Jane', 'Klaus', 'Anja', 'Ralph', 'Bahattin', 'Patrick', 'Frank', 'Sophia', 'Max', 'Sadık'];

    private const array LAST_NAMES = ['Alvarado', 'Vasques', 'Ménard', 'Bourget', 'Swami', 'Biddle', 'Carranza', 'Ward', 'Ballesteros', 'Palacios', 'Olszewski', 'Yiğit', 'Baker', 'Baier', 'Karasu', 'Arce', 'Knight', 'Climent', 'Bélair', 'Irmak', 'Akbulut', 'Meriç', 'Demirhan', 'Raza', 'İlhan', 'Doğru', 'Burger', 'Champagne', 'Valle', 'Baader', 'Ehrlichmann', 'Fleischer', 'Sayan', 'Ruais', 'Godin', 'Poissonnier', 'Gómez', 'Erel', 'Pozo', 'Simón', 'Lemus', 'Zimmerman', 'Gerste', 'Waechter', 'Yılmaz', 'Kappel', 'Kuester', 'Kappel', 'Schmidt', 'Şenel'];

    private const array COURSES = ['Linear Algebra', 'Analysis I', 'Analysis II', 'Discrete Mathematics', 'Introduction to Programming', 'Object-Oriented Programming', 'Algorithms and Data Structures', 'Databases', 'Operating Systems', 'Computer Networks', 'Software Engineering', 'Distributed Systems', 'IT Security', 'Web Development', 'Mobile Applications', 'Machine Learning', 'Data Visualization', 'Theoretical Computer Science', 'Compiler Construction', 'Cloud Computing', 'Statistics', 'Human Anatomy', 'Physiology', 'Epidemiology', 'Health Economics', 'Medical Ethics and Data Protection', 'Quality Management in Healthcare', 'Interoperability in Healthcare', 'Prevention and Health Promotion', 'Hospital Management', 'Biomechanics', 'Business Administration', 'Investment and Finance', 'Accounting', 'Marketing', 'Microeconomics', 'Project Management', 'Research Methods', 'Scientific Writing', 'Presentation Techniques'];

    private const array EVENTS = ['Orientation Week', 'Info Session Master Programmes', 'Welcome Day', 'Graduate Colloquium', 'Career Day', 'Open Lecture Series', 'Faculty Assembly', 'Information Event Study Abroad', 'Library Introduction', 'First Semester Briefing'];

    private const array STAFF_ROOMS = ['Office Hours', 'Team Meeting', 'Jour Fixe', 'Faculty Board', 'Doctoral Meeting', 'Digital Office', 'Coffee Corner', 'Study Programme Planning', 'Timetable Planning', 'Accreditation', 'Lab Meeting', 'Thesis Supervision', 'Colloquium', 'Department Meeting', 'Committee Meeting', 'Mentoring', 'IT Support', 'Exam Board', 'Student Council', 'Appointment Committee', 'Project Meeting', 'Interview Room', 'Weekly', 'Consultation', 'Secretariat', 'Meeting Room'];

    private const array STUDENT_ROOMS = ['Study Group', 'Exam Prep', 'Project Work', 'Group Project', 'Learning Group', 'Homework', 'Presentation Prep', 'Lab Report', 'Thesis', 'Tutorial Group', 'Practice Room', 'My Room', 'Room', 'Meeting', 'Meeting room', 'Team', 'Mentoring Group', 'Hangout', 'Project', 'Exercise', 'Test', 'Learning'];

    private const array EXAM_ROOMS = ['Oral Exam', 'Final Presentations', 'Thesis Defense', 'Exam', 'Presentations'];

    /** Distribution of the meetings per room: [min, max, number of rooms] */
    private const array MEETINGS_PER_ROOM = [[0, 0, 7], [1, 4, 315], [5, 19, 259], [20, 99, 229], [100, 700, 93]];

    /** Age distribution of the rooms (rooms inactive for a year are deleted): [min days, max days, weight] */
    private const array ROOM_AGE = [[1, 365, 294], [365, 730, 257], [730, 1095, 102], [1095, 1460, 66], [1460, 1825, 47], [1825, self::SYSTEM_AGE_DAYS, 137]];

    /** Meeting durations in minutes: [min, max, weight] */
    private const array DURATIONS = [[1, 4, 5405], [5, 29, 6319], [30, 59, 5315], [60, 119, 10629], [120, 239, 5272], [240, 600, 1521]];

    /** Meeting starts per hour of the day (UTC) */
    private const array HOURS = [25, 5, 10, 8, 72, 1283, 2421, 4216, 3726, 3458, 2697, 2735, 3049, 2721, 2167, 1596, 1351, 874, 749, 591, 351, 197, 95, 64];

    /** Meeting starts per day of the week (Sunday to Saturday) */
    private const array WEEKDAYS = [1386, 5812, 7480, 6523, 7566, 4974, 720];

    /** Meeting starts per month (January to December) */
    private const array MONTHS = [718, 566, 556, 762, 761, 775, 733, 349, 713, 802, 1007, 761];

    /**
     * Room profiles: number of rooms, room type, owner group, average peak participants, share of participants with
     * video, share of rooms with attendance recording, share of rooms with members
     *
     * @var array<string, array{count: int, type: string, students: bool, participants: float, video: float, attendance: float, members: float}>
     */
    private const array PROFILES = [
        'lecture' => ['count' => 139, 'type' => 'Lecture', 'students' => false, 'participants' => 12, 'video' => 0.08, 'attendance' => 0.4, 'members' => 0.35],
        'event' => ['count' => 36, 'type' => 'Lecture', 'students' => false, 'participants' => 31, 'video' => 0.06, 'attendance' => 0.3, 'members' => 0.2],
        'staff' => ['count' => 185, 'type' => 'Meeting', 'students' => false, 'participants' => 3, 'video' => 0.5, 'attendance' => 0.03, 'members' => 0.35],
        'student' => ['count' => 475, 'type' => 'Meeting', 'students' => true, 'participants' => 2.4, 'video' => 0.12, 'attendance' => 0.01, 'members' => 0.15],
        'exam' => ['count' => 36, 'type' => 'Exam', 'students' => false, 'participants' => 3.3, 'video' => 0.65, 'attendance' => 0.1, 'members' => 0.3],
        'seminar' => ['count' => 32, 'type' => 'Seminar', 'students' => false, 'participants' => 3.7, 'video' => 0.05, 'attendance' => 0.1, 'members' => 0.3],
    ];

    private int $now;

    /** @var int[] */
    private array $staffIds = [];

    /** @var int[] */
    private array $studentIds = [];

    /** @var array<string, string> */
    private array $usedRoomIds = [];

    /** @var list<array<string, mixed>> */
    private array $statRows = [];

    /** @var list<array<string, mixed>> */
    private array $attendeeRows = [];

    public function __construct(private Server $server, private Role $teacher, private Role $student) {}

    public function run(): void
    {
        mt_srand(20210304);
        // Recording ~600k queries would exhaust the memory
        Telescope::stopRecording();
        $this->now = time();

        // Statistics and attendance are written while generating the meetings, before the meetings themselves
        Schema::withoutForeignKeyConstraints(function () {
            $this->createUsers();
            $this->createRoomsWithMeetings();
            $this->createShowcaseRoom();
        });
    }

    private function createUsers(): void
    {
        $password = Hash::make(Str::random(32));
        $firstId = (int) DB::table('users')->max('id') + 1;
        $emails = [];
        $users = [];

        for ($i = 0; $i < self::STAFF_COUNT + self::STUDENT_COUNT; $i++) {
            $firstname = $this->pick(self::FIRST_NAMES);
            $lastname = $this->pick(self::LAST_NAMES);
            $email = Str::lower(Str::ascii($firstname.'.'.$lastname));
            $emails[$email] = ($emails[$email] ?? 0) + 1;
            $createdAt = $this->now - mt_rand(0, self::SYSTEM_AGE_DAYS * 86400);

            $users[] = [
                'firstname' => $firstname,
                'lastname' => $lastname,
                'email' => $email.($emails[$email] > 1 ? $emails[$email] : '').'@example.org',
                'password' => $password,
                'authenticator' => 'local',
                'locale' => $this->chance(0.87) ? 'de' : 'en',
                'timezone' => 'Europe/Berlin',
                'last_login' => $this->date(mt_rand($createdAt, $this->now)),
                'created_at' => $this->date($createdAt),
                'updated_at' => $this->date($createdAt),
            ];
        }

        foreach (array_chunk($users, self::CHUNK_SIZE) as $chunk) {
            DB::table('users')->insert($chunk);
        }

        $ids = DB::table('users')->where('id', '>=', $firstId)->orderBy('id')->pluck('id')->all();
        $this->staffIds = array_slice($ids, 0, self::STAFF_COUNT);
        $this->studentIds = array_slice($ids, self::STAFF_COUNT);

        $roleUsers = [];
        foreach ($this->staffIds as $id) {
            $roleUsers[] = ['user_id' => $id, 'role_id' => $this->teacher->id, 'automatic' => false];
        }
        foreach ($this->studentIds as $id) {
            $roleUsers[] = ['user_id' => $id, 'role_id' => $this->student->id, 'automatic' => false];
        }
        foreach (array_chunk($roleUsers, self::CHUNK_SIZE) as $chunk) {
            DB::table('role_user')->insert($chunk);
        }
    }

    private function createRoomsWithMeetings(): void
    {
        $roomTypeIds = DB::table('room_types')->pluck('id', 'name');

        // Room profile of each room, shuffled so the room ages and meeting counts get mixed across the profiles
        $profiles = [];
        foreach (self::PROFILES as $name => $profile) {
            array_push($profiles, ...array_fill(0, $profile['count'], $name));
        }
        shuffle($profiles);

        // Older rooms only survive the automatic deletion if they are used, so the busiest rooms are the oldest ones
        $ages = array_map(fn () => $this->weighted(self::ROOM_AGE) * 86400, $profiles);
        $meetingCounts = array_map(fn () => $this->weighted(self::MEETINGS_PER_ROOM, $this->busyRoomMeetingCount(...)), $profiles);
        rsort($meetingCounts);
        $sortKeys = array_map(fn (int $age) => $age * (0.5 + mt_rand() / mt_getrandmax()), $ages);
        arsort($sortKeys);
        $order = array_keys($sortKeys);

        $studentOwners = $this->studentIds;
        shuffle($studentOwners);

        $rooms = [];
        $members = [];
        $favorites = [];
        $meetings = [];

        foreach ($order as $rank => $index) {
            $profileName = $profiles[$index];
            $profile = self::PROFILES[$profileName];
            $meetingCount = $meetingCounts[$rank];
            // Rooms without meetings are deleted after 90 days
            $createdAt = $this->now - ($meetingCount === 0 ? mt_rand(86400, 80 * 86400) : $ages[$index]);

            $ownerId = $profile['students']
                ? array_pop($studentOwners)
                // A few employees own most of the rooms
                : $this->staffIds[(int) floor((mt_rand() / mt_getrandmax()) ** 3 * count($this->staffIds))];

            $room = $this->room($profileName, $ownerId, $roomTypeIds[$profile['type']], $createdAt);
            $room['record_attendance'] = $this->chance($profile['attendance']);

            // Room members
            $roomMemberIds = [];
            if ($this->chance($profile['members'])) {
                $pool = $profile['students'] || $profileName !== 'staff' ? $this->studentIds : $this->staffIds;
                $memberCount = min(70, 1 + (int) round(-log(1 - mt_rand() / (mt_getrandmax() + 1)) * 3.7));
                foreach (array_diff((array) array_rand(array_flip($pool), $memberCount), [$ownerId]) as $memberId) {
                    $roomMemberIds[] = $memberId;
                    $members[] = ['room_id' => $room['id'], 'user_id' => $memberId, 'role' => $this->pick([RoomUserRole::USER, RoomUserRole::USER, RoomUserRole::USER, RoomUserRole::USER, RoomUserRole::MODERATOR, RoomUserRole::MODERATOR, RoomUserRole::CO_OWNER, RoomUserRole::CO_OWNER, RoomUserRole::CO_OWNER])->value];
                }
            }

            // Favorites of the owner and the members
            foreach ([$ownerId, ...$roomMemberIds] as $userId) {
                if ($this->chance(0.4)) {
                    $favorites[] = ['room_id' => $room['id'], 'user_id' => $userId];
                }
            }

            // Meetings: most rooms are still in use, the others had their last activity within the last year
            $lastActivity = $this->chance(0.6) ? $this->now : $this->now - mt_rand(0, min(self::RETENTION_DAYS * 86400, $this->now - $createdAt));
            $roomParticipants = $profile['participants'] * (0.4 + 1.2 * mt_rand() / mt_getrandmax());
            $latest = null;
            foreach ($this->meetingTimes($meetingCount, $createdAt, $lastActivity) as [$start, $end]) {
                $meeting = $this->meeting($room, $start, $end, $roomParticipants, $profile['video']);
                $meetings[] = $meeting;
                $latest = $meeting;
            }

            $room['meeting_id'] = $latest['id'] ?? null;
            $room['participant_count'] = $latest['participant_count'] ?? null;
            $room['listener_count'] = $latest ? 0 : null;
            $room['voice_participant_count'] = $latest['voice_participant_count'] ?? null;
            $room['video_count'] = $latest['video_count'] ?? null;

            $rooms[] = $room;
        }

        foreach (array_chunk($rooms, self::CHUNK_SIZE) as $chunk) {
            DB::table('rooms')->insert($chunk);
        }
        foreach (array_chunk($members, self::CHUNK_SIZE) as $chunk) {
            DB::table('room_user')->insert($chunk);
        }
        foreach (array_chunk($favorites, self::CHUNK_SIZE) as $chunk) {
            DB::table('room_favorites')->insert($chunk);
        }

        $meetings = array_map(fn (array $meeting) => array_diff_key($meeting, ['participant_count' => 0, 'voice_participant_count' => 0, 'video_count' => 0]), $meetings);
        foreach (array_chunk($meetings, self::CHUNK_SIZE) as $chunk) {
            DB::table('meetings')->insert($chunk);
        }

        $this->flushStats(true);
        $this->flushAttendees(true);
    }

    /**
     * @return array<string, mixed>
     */
    private function room(string $profile, int $ownerId, int $roomTypeId, int $createdAt): array
    {
        $course = $this->pick(self::COURSES);

        $name = match ($profile) {
            'lecture' => $course.$this->pick(['', '', '', ' '.$this->term($createdAt), ' (Lecture)', ' II', ' Q&A']),
            'event' => $this->pick(self::EVENTS).$this->pick(['', '', ' '.$this->term($createdAt)]),
            'staff' => $this->pick(self::STAFF_ROOMS).$this->pick(['', '', '', ' 2', ' Group '.mt_rand(1, 4), ' '.$this->pick(self::COURSES)]),
            'student' => $this->pick([
                fn () => $this->pick(self::STUDENT_ROOMS),
                fn () => $this->pick(self::STUDENT_ROOMS).' '.$this->pick(self::COURSES),
                fn () => $course.' (Group '.mt_rand(1, 12).')',
                fn () => $this->pick(self::FIRST_NAMES)."'s room",
            ])(),
            'exam' => $this->pick([$this->pick(self::EXAM_ROOMS).' '.$course, 'Exam - '.$course, $course.' Presentations']),
            'seminar' => $this->pick([$course.' Exercise', $course.' Group '.mt_rand(1, 6), 'Tutorial '.$course]),
        };

        $expertMode = $this->chance(0.46);

        return [
            'id' => $this->roomId(),
            'name' => $name,
            'user_id' => $ownerId,
            'room_type_id' => $roomTypeId,
            'access_code' => $this->chance(0.76) ? mt_rand(100000000, 999999999) : null,
            'allow_guests' => $this->chance(0.25),
            'expert_mode' => $expertMode,
            'visibility' => $expertMode && $this->chance(0.19) ? 1 : 0,
            'allow_membership' => $expertMode && $this->chance(0.26),
            'everyone_can_start' => $expertMode && $this->chance(0.24),
            'lobby' => $expertMode && $this->chance(0.3) ? mt_rand(1, 2) : 0,
            'mute_on_start' => $expertMode && $this->chance(0.4),
            'created_at' => $this->date($createdAt),
            'updated_at' => $this->date($createdAt),
        ];
    }

    /**
     * Start and end of the meetings of a room, without overlaps
     *
     * @return list<array{int, int}>
     */
    private function meetingTimes(int $count, int $from, int $to): array
    {
        $starts = [];
        while (count($starts) < $count) {
            $day = mt_rand($from, $to);
            [$weekday, $month] = explode(' ', gmdate('w n', $day));
            if (mt_rand(1, 7566) > self::WEEKDAYS[$weekday] || mt_rand(1, 1007) > self::MONTHS[$month - 1]) {
                continue;
            }
            $start = intdiv($day, 86400) * 86400 + $this->weighted(array_map(fn ($weight, $hour) => [$hour, $hour, $weight], self::HOURS, array_keys(self::HOURS))) * 3600 + mt_rand(0, 3599);
            if ($start < $this->now) {
                $starts[] = $start;
            }
        }
        sort($starts);

        $times = [];
        $previousEnd = 0;
        foreach ($starts as $start) {
            $start = max($start, $previousEnd + mt_rand(60, 600));
            $end = $start + $this->weighted(self::DURATIONS) * 60 + mt_rand(0, 59);
            if ($end >= $this->now) {
                break;
            }
            $times[] = [$start, $end];
            $previousEnd = $end;
        }

        return $times;
    }

    /**
     * Meeting row, with its statistics and attendance if the meeting is within the retention period
     *
     * @param  array<string, mixed>  $room
     * @param  int[]|null  $attendeePool  Users that attend the meeting, default: all students
     * @return array<string, mixed>
     */
    private function meeting(array $room, int $start, int $end, float $roomParticipants, float $videoShare, ?array $attendeePool = null): array
    {
        $id = Str::uuid()->toString();
        $minutes = max(1, intdiv($end - $start, 60));
        $inRetention = $end > $this->now - self::RETENTION_DAYS * 86400;
        $recordAttendance = $inRetention && $room['record_attendance'];

        // Short meetings are mostly someone testing alone
        $peak = $minutes < 5 || $this->chance(0.05) ? 1 : max(1, min(140, (int) round($roomParticipants * (0.5 + mt_rand() / mt_getrandmax()) * ($this->chance(0.03) ? 4 : 1))));

        $participants = $voice = $video = 0;
        if ($inRetention) {
            for ($minute = 0; $minute <= $minutes; $minute++) {
                // Participants join during the first minutes and leave at the end
                $ramp = min(1, ($minute + 1) / 5, ($minutes - $minute + 1) / 3);
                $participants = max(1, (int) round($peak * $ramp * (0.9 + 0.2 * mt_rand() / mt_getrandmax())));
                $voice = (int) round($participants * (0.85 + 0.15 * mt_rand() / mt_getrandmax()));
                $video = min($participants, (int) round($participants * $videoShare * 2 * mt_rand() / mt_getrandmax()));
                $this->statRows[] = [
                    'meeting_id' => $id,
                    'participant_count' => $participants,
                    'listener_count' => 0,
                    'voice_participant_count' => $voice,
                    'video_count' => $video,
                    'created_at' => $this->date($start + $minute * 60),
                    'updated_at' => $this->date($start + $minute * 60),
                ];
            }
            $this->flushStats();
        }

        if ($recordAttendance) {
            $attendees = $peak + mt_rand(0, (int) ($peak * 0.6));
            $attendeePool ??= $this->studentIds;
            $userIds = (array) array_rand(array_flip($attendeePool), max(1, min(count($attendeePool), (int) round($attendees * 0.8))));
            foreach (range(1, $attendees) as $index) {
                $join = $start + (int) (($end - $start) * 0.2 * (mt_rand() / mt_getrandmax()) ** 3);
                $isGuest = $index > count($userIds);
                $this->attendeeRows[] = [
                    'meeting_id' => $id,
                    'user_id' => $isGuest ? null : $userIds[$index - 1],
                    'name' => $isGuest ? $this->pick(self::FIRST_NAMES).' '.$this->pick(self::LAST_NAMES) : null,
                    'session_id' => $isGuest ? Str::random(64) : null,
                    'join' => $this->date($join),
                    'leave' => $this->date(mt_rand($join, $end)),
                ];
            }
            $this->flushAttendees();
        }

        return [
            'id' => $id,
            'room_id' => $room['id'],
            'server_id' => $this->server->id,
            'start' => $this->date($start),
            'end' => $this->date($end),
            'record_attendance' => $recordAttendance,
            'created_at' => $this->date($start),
            'updated_at' => $this->date($end),
            'participant_count' => $participants ?: $peak,
            'voice_participant_count' => $voice ?: $peak,
            'video_count' => $video,
        ];
    }

    /**
     * Turns the Anatomy room of Daniel Osorio into a room that shows every feature: a weekly lecture during the
     * lecture periods of the last two years with statistics and attendance, many members, personalized links and a
     * recording.
     */
    private function createShowcaseRoom(): void
    {
        $room = ['id' => 'abc-def-123', 'record_attendance' => true];
        DB::table('rooms')->where('id', $room['id'])->update(['record_attendance' => true, 'record' => true]);

        $memberIds = array_slice($this->studentIds, 0, 45);
        $members = array_map(fn (int $userId, int $index) => [
            'room_id' => $room['id'],
            'user_id' => $userId,
            'role' => ($index < 3 ? RoomUserRole::MODERATOR : RoomUserRole::USER)->value,
        ], $memberIds, array_keys($memberIds));
        DB::table('room_user')->insert($members);

        DB::table('room_personalized_links')->insert(array_map(fn (array $link) => [
            'token' => Str::random(100),
            'room_id' => $room['id'],
            'firstname' => $link[0],
            'lastname' => $link[1],
            'role' => $link[2]->value,
            'last_usage' => $link[3] ? $this->date($this->now - $link[3] * 86400) : null,
            'created_at' => $this->date($this->now - 120 * 86400),
            'updated_at' => $this->date($this->now - 120 * 86400),
        ], [
            ['Guest', 'Lecturer', RoomUserRole::MODERATOR, 14],
            ['Exchange', 'Student', RoomUserRole::USER, 3],
            ['Visiting', 'Professor', RoomUserRole::MODERATOR, null],
            ['Teaching', 'Assistant', RoomUserRole::MODERATOR, 7],
            ['Guest', 'Auditor', RoomUserRole::USER, 30],
        ]));

        // Tuesday lecture (08:15 UTC, ~90 minutes) in the lecture periods (April to July, October to January)
        $latest = null;
        for ($week = $this->now - 2 * 365 * 86400; $week < $this->now; $week += 7 * 86400) {
            $tuesday = strtotime('tuesday this week', $week);
            $start = $tuesday - $tuesday % 86400 + 8 * 3600 + 15 * 60 + mt_rand(-120, 180);
            $end = $start + mt_rand(85, 95) * 60;
            if ($end >= $this->now || in_array((int) gmdate('n', $start), [2, 3, 8, 9], true)) {
                continue;
            }
            $latest = $this->meeting($room, $start, $end, 32, 0.05, $memberIds);
            DB::table('meetings')->insert(array_diff_key($latest, ['participant_count' => 0, 'voice_participant_count' => 0, 'video_count' => 0]));
        }

        $this->importShowcaseRecording($room['id'], $latest['start']);

        DB::table('rooms')->where('id', $room['id'])->update([
            'meeting_id' => $latest['id'],
            'participant_count' => $latest['participant_count'],
            'listener_count' => 0,
            'voice_participant_count' => $latest['voice_participant_count'],
            'video_count' => $latest['video_count'],
        ]);
        $this->flushStats(true);
        $this->flushAttendees(true);
    }

    /**
     * Imports a real BigBlueButton recording (all formats) with the regular import job into a short recorded
     * session on the Thursday before the given lecture
     */
    private function importShowcaseRecording(string $roomId, string $lectureStart): void
    {
        // Meeting the recording belongs to, the id is the meetingId in the metadata.xml files of the archive
        $start = strtotime($lectureStart.' UTC') - 5 * 86400 + 4 * 3600;
        $end = $start + 155;
        $meetingId = 'bf8d59d9-9b80-4666-be2c-4b7e56f5b8c9';
        DB::table('meetings')->insert([
            'id' => $meetingId,
            'room_id' => $roomId,
            'server_id' => $this->server->id,
            'start' => $this->date($start),
            'end' => $this->date($end),
            'record' => true,
            'created_at' => $this->date($start),
            'updated_at' => $this->date($end),
        ]);

        Storage::disk('recordings-spool')->put('demo-anatomy.tar', File::get(__DIR__.'/recordings/anatomy-recording.tar'));
        ProcessRecording::dispatchSync('demo-anatomy.tar');

        // The archive was recorded in 2024, move it to the demo meeting
        Recording::where('meeting_id', $meetingId)->update([
            'description' => 'Anatomy Q&A session',
            'start' => $this->date($start),
            'end' => $this->date($end),
        ]);
    }

    private function flushStats(bool $force = false): void
    {
        if ($this->statRows && ($force || count($this->statRows) >= self::CHUNK_SIZE)) {
            DB::table('meeting_stats')->insert($this->statRows);
            $this->statRows = [];
        }
    }

    private function flushAttendees(bool $force = false): void
    {
        if ($this->attendeeRows && ($force || count($this->attendeeRows) >= self::CHUNK_SIZE)) {
            DB::table('meeting_attendees')->insert($this->attendeeRows);
            $this->attendeeRows = [];
        }
    }

    private function busyRoomMeetingCount(int $min, int $max): int
    {
        // Few rooms are used very often (e.g. weekly lectures over years)
        return $min === 100 ? min($max, 100 + (int) round(-log(1 - mt_rand() / (mt_getrandmax() + 1)) * 80)) : mt_rand($min, $max);
    }

    /**
     * Picks a value from weighted ranges [min, max, weight]
     *
     * @param  list<array{int, int, int}>  $ranges
     */
    private function weighted(array $ranges, ?callable $valueInRange = null): int
    {
        $value = mt_rand(1, array_sum(array_column($ranges, 2)));
        foreach ($ranges as [$min, $max, $weight]) {
            if (($value -= $weight) <= 0) {
                return $valueInRange ? $valueInRange($min, $max) : mt_rand($min, $max);
            }
        }

        return $ranges[0][0];
    }

    /**
     * Semester the given time belongs to, e.g. "SS 25" or "WS 25/26"
     */
    private function term(int $time): string
    {
        [$year, $month] = array_map(intval(...), explode(' ', gmdate('y n', $time)));

        return match (true) {
            $month >= 4 && $month <= 9 => 'SS '.$year,
            $month >= 10 => sprintf('WS %02d/%02d', $year, $year + 1),
            default => sprintf('WS %02d/%02d', $year - 1, $year),
        };
    }

    private function roomId(): string
    {
        do {
            $id = implode('-', str_split(substr(str_shuffle(str_repeat('abcdefghijklmnopqrstuvwxyz0123456789', 3)), 0, 9), 3));
        } while (isset($this->usedRoomIds[$id]) || str_starts_with($id, 'abc-def-'));

        return $this->usedRoomIds[$id] = $id;
    }

    /**
     * @template T
     *
     * @param  array<T>  $values
     * @return T
     */
    private function pick(array $values): mixed
    {
        return $values[mt_rand(0, count($values) - 1)];
    }

    private function chance(float $probability): bool
    {
        return mt_rand() / mt_getrandmax() < $probability;
    }

    private function date(int $time): string
    {
        return gmdate('Y-m-d H:i:s', $time);
    }
}
