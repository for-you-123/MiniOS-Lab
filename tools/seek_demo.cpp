#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <stdlib.h>
int main(int argc,char **argv){
 setbuf(stdout,NULL);
 int fd,p[2];
 if(argc!=5)return 2;
 if(!strcmp(argv[1],"pipe")){
  if(pipe(p)||write(p[1],"ABCDEF",6)!=6||close(p[1]))return 2;
  fd=p[0];
 }else fd=open("sample.txt",O_RDONLY);
 if(fd<0)return 2;
 char buf[4]={0};
 if(read(fd,buf,3)!=3)return 2;
 printf("read = %s\n",buf);
 int mode=atoi(argv[4]);
 off_t pos=lseek(fd,atoi(argv[2]),atoi(argv[3]));
 if(pos==-1){
   if(mode==1){perror("lseek");close(fd);return 1;}
   if(mode==2 && errno==ESPIPE){puts("ESPIPE: 顺序读取");}
   else if(mode==2){perror("lseek");close(fd);return 1;}
 }else printf("offset = %ld\n",(long)pos);
 ssize_t n=read(fd,buf,3);
 if(n<0)return 2;
 buf[n]=0;
 printf("read = %s\n",n?buf:"EOF");
 return close(fd)!=0;
}
